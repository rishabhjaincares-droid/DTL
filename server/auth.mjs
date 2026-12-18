import { betterAuth, APIError } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { randomBytes, createHash } from 'node:crypto';

export const invitationHash = value => createHash('sha256').update(value).digest('hex');

export async function createAuthentication(store, origins, extraOptions = {}) {
  const { sql } = store;
  await sql.exec(`
    CREATE TABLE IF NOT EXISTS auth_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_invitations(token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, workspace_id TEXT NOT NULL REFERENCES users(id), expires BIGINT NOT NULL);
  `);
  await sql.run(
    'INSERT INTO auth_settings VALUES(?,?) ON CONFLICT (key) DO NOTHING',
    'secret',
    randomBytes(48).toString('base64url')
  );
  const secretRow = await sql.get("SELECT value FROM auth_settings WHERE key='secret'");

  const pendingRollNos = new Map();
  const pendingInstitutes = new Map();

  const options = {
    appName: 'Scholarly',
    baseURL: process.env.BETTER_AUTH_URL ?? process.env.RENDER_EXTERNAL_URL ?? origins[0],
    basePath: '/api/auth',
    secret: process.env.BETTER_AUTH_SECRET ?? secretRow.value,
    database: sql.authDatabase,
    trustedOrigins: origins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url, token }) => {
        if (typeof extraOptions.onResetPassword === 'function') {
          await extraOptions.onResetPassword({ user, url, token });
        }
        const origin = process.env.BETTER_AUTH_URL ?? process.env.RENDER_EXTERNAL_URL ?? origins[0];
        const resetLink = `${origin}/?resetToken=${encodeURIComponent(token)}#Reset`;
        const apiKey = process.env.RESEND_API_KEY;
        const from = process.env.EMAIL_FROM || 'Scholarly <onboarding@resend.dev>';
        if (apiKey) {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              from,
              to: user.email,
              subject: 'Reset your Scholarly password',
              html: `<p>Hi ${String(user.name || '').replace(/[<>&]/g, '')},</p><p>Click the link below to reset your Scholarly password (valid for 1 hour):</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you did not request this, you can safely ignore this email.</p>`
            })
          });
          if (!res.ok) {
            console.error('[Scholarly Auth] Failed to send reset email:', res.status);
          }
          return;
        }
        if (process.env.NODE_ENV !== 'test') {
          console.info(`[Scholarly Auth] Password reset requested for ${user.email}. Reset link: ${resetLink} (token: ${token})`);
        }
      }
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 30,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 5 },
        '/reset-password': { window: 60, max: 5 }
      }
    },
    user: {
      modelName: 'auth_user',
      additionalFields: {
        workspaceId: {
          type: 'string',
          required: true,
          input: false,
          defaultValue: () => 'student-' + randomBytes(12).toString('hex')
        }
      }
    },
    session: { modelName: 'auth_session', expiresIn: 60 * 60 * 24, updateAge: 60 * 60 },
    account: { modelName: 'auth_account' },
    verification: { modelName: 'auth_verification' },
    advanced: {
      cookiePrefix: 'scholarly',
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
      },
      ipAddress: { ipAddressHeaders: ['x-scholarly-ip'] }
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, context) => {
            const name = user.name?.trim();
            if (!name || name.length > 100) {
              throw new APIError('BAD_REQUEST', { message: 'Enter a name between 1 and 100 characters.' });
            }
            const code = context?.body?.invitationCode;
            let workspaceId = 'student-' + randomBytes(12).toString('hex');
            if (code) {
              if (typeof code !== 'string' || code.length > 128) {
                throw new APIError('BAD_REQUEST', { message: 'Invalid invitation code.' });
              }
              const invitation = await sql.get(
                'SELECT * FROM auth_invitations WHERE token_hash=? AND email=? AND expires>?',
                invitationHash(code),
                user.email.toLowerCase(),
                Date.now()
              );
              const existingAccount = invitation
                ? await sql.get('SELECT id FROM auth_user WHERE "workspaceId"=?', invitation.workspace_id)
                : null;
              if (!invitation || existingAccount) {
                throw new APIError('BAD_REQUEST', { message: 'This invitation is invalid, expired, or already used.' });
              }
              workspaceId = invitation.workspace_id;
            }
            const rawRoll = typeof context?.body?.rollNo === 'string' ? context.body.rollNo.trim().toUpperCase() : '';
            if (rawRoll) {
              if (!/^[A-Z0-9_-]{2,30}$/.test(rawRoll)) {
                throw new APIError('BAD_REQUEST', { message: 'Roll number must be 2–30 letters, digits, hyphens, or underscores.' });
              }
              const clash = await sql.get('SELECT id FROM users WHERE UPPER(roll_no)=?', rawRoll);
              if (clash) {
                throw new APIError('BAD_REQUEST', { message: 'That roll number is already registered.' });
              }
              pendingRollNos.set(workspaceId, rawRoll);
            }
            const rawInstCode = typeof context?.body?.instituteCode === 'string' ? context.body.instituteCode.trim() : '';
            if (store.institutes) {
              try {
                const resolved = await store.institutes.resolveInstituteForSignup({
                  instituteCode: rawInstCode,
                  email: user.email
                });
                pendingInstitutes.set(workspaceId, resolved);
              } catch (err) {
                throw new APIError('BAD_REQUEST', { message: err instanceof Error ? err.message : 'Invalid institute code.' });
              }
            }
            return { data: { ...user, name, workspaceId } };
          },
          after: async user => {
            // Public signup creates an isolated student, unless a valid faculty invite code was provided.
            const chosenRoll = pendingRollNos.get(user.workspaceId) ?? `STU-${randomBytes(2).toString('hex').toUpperCase()}`;
            pendingRollNos.delete(user.workspaceId);
            const instInfo = pendingInstitutes.get(user.workspaceId) ?? { instituteId: 'inst-default', isTeacherJoin: false };
            pendingInstitutes.delete(user.workspaceId);
            const role = instInfo.isTeacherJoin ? 'Teacher' : 'Student';
            const initialClass = role === 'Teacher' ? 'CS 2A' : 'unassigned-' + user.workspaceId;
            await sql.run(
              'INSERT INTO users(id, role, name, class_id, roll_no, institute_id) VALUES(?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
              user.workspaceId,
              role,
              user.name,
              initialClass,
              chosenRoll,
              instInfo.instituteId
            );
            await sql.run("UPDATE meta SET value=value+1 WHERE key='revision'");
          }
        }
      }
    }
  };

  const { runMigrations } = await getMigrations(options);
  await runMigrations();
  await sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS auth_workspace_unique ON auth_user("workspaceId")');
  return betterAuth(options);
}
