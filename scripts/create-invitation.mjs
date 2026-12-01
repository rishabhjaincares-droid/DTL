import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { openDatabase } from '../server/database.mjs';
import { createAuthentication, invitationHash } from '../server/auth.mjs';

const args = process.argv.slice(2);
const value = flag => args[args.indexOf(flag) + 1];
const email = args.includes('--email') ? value('--email')?.trim().toLowerCase() : '';
const userId = args.includes('--user') ? value('--user') : '';
if (!email || !/^\S+@\S+\.\S+$/.test(email) || !userId) {
  console.error('Usage: npm run auth:invite -- --email teacher@college.edu --user MC');
  process.exit(1);
}

const store = await openDatabase(process.env.SCHOLARLY_DB_PATH ?? resolve('data/scholarly.sqlite'), {
  databaseUrl: process.env.DATABASE_URL
});
try {
  await createAuthentication(store, ['http://127.0.0.1:5173']);
  const user = await store.sql.get('SELECT * FROM users WHERE id=?', userId);
  if (!user) throw new Error('No academic identity exists with that ID.');
  if (await store.sql.get('SELECT id FROM auth_user WHERE "workspaceId"=?', userId)) {
    throw new Error('This identity already has an account.');
  }
  const code = randomBytes(24).toString('base64url');
  await store.sql.run('DELETE FROM auth_invitations WHERE workspace_id=? OR email=?', userId, email);
  await store.sql.run(
    'INSERT INTO auth_invitations VALUES(?,?,?,?)',
    invitationHash(code),
    email,
    userId,
    Date.now() + 24 * 60 * 60 * 1000
  );
  console.log(
    `Invitation for ${email} · ${user.name} (${user.role})\nCode: ${code}\nExpires in 24 hours. Enter this code and email on the signup page.`
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await store.close();
}
