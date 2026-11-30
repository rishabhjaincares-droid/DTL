import { betterAuth, APIError } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { randomBytes, createHash } from 'node:crypto';

export const invitationHash = value => createHash('sha256').update(value).digest('hex');

export async function createAuthentication(store, origins) {
  const { db } = store;
  db.exec(`CREATE TABLE IF NOT EXISTS auth_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_invitations(token_hash TEXT PRIMARY KEY,email TEXT NOT NULL,workspace_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);`);
  db.prepare('INSERT OR IGNORE INTO auth_settings VALUES(?,?)').run('secret',randomBytes(48).toString('base64url'));
  const options = {
    appName:'Scholarly',
    baseURL:process.env.BETTER_AUTH_URL ?? origins[0],
    basePath:'/api/auth',
    secret:process.env.BETTER_AUTH_SECRET ?? db.prepare("SELECT value FROM auth_settings WHERE key='secret'").get().value,
    database:db,
    trustedOrigins:origins,
    emailAndPassword:{enabled:true,minPasswordLength:12,maxPasswordLength:128},
    rateLimit:{enabled:true,storage:'database',window:60,max:30,customRules:{'/sign-in/email':{window:60,max:5},'/sign-up/email':{window:60,max:5}}},
    user:{modelName:'auth_user',additionalFields:{workspaceId:{type:'string',required:true,input:false,defaultValue:()=> 'student-'+randomBytes(12).toString('hex')}}},
    session: {modelName:'auth_session',expiresIn:60*60*24,updateAge:60*60},
    account:{modelName:'auth_account'},
    verification:{modelName:'auth_verification'},
    advanced:{cookiePrefix:'scholarly',defaultCookieAttributes:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'},ipAddress:{ipAddressHeaders:['x-scholarly-ip']}},
    databaseHooks:{user:{create:{
      before:async (user,context)=>{
        const name=user.name?.trim();
        if(!name||name.length>100)throw new APIError('BAD_REQUEST',{message:'Enter a name between 1 and 100 characters.'});
        const code=context?.body?.invitationCode;
        let workspaceId='student-'+randomBytes(12).toString('hex');
        if(code) {
          if(typeof code!=='string'||code.length>128)throw new APIError('BAD_REQUEST',{message:'Invalid invitation code.'});
          const invitation=db.prepare('SELECT * FROM auth_invitations WHERE token_hash=? AND email=? AND expires>?').get(invitationHash(code),user.email.toLowerCase(),Date.now());
          if(!invitation||db.prepare('SELECT id FROM auth_user WHERE workspaceId=?').get(invitation.workspace_id))throw new APIError('BAD_REQUEST',{message:'This invitation is invalid, expired, or already used.'});
          workspaceId=invitation.workspace_id;
        }
        return {data:{...user,name,workspaceId}};
      },
      after:async user=>{
        // Public signup creates an isolated student, never a teacher or an enrolled class member.
        db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?)').run(user.workspaceId,'Student',user.name,'unassigned-'+user.workspaceId);
        db.prepare("UPDATE meta SET value=value+1 WHERE key='revision'").run();
      },
    }}},
  };
  const {runMigrations}=await getMigrations(options);
  await runMigrations();
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS auth_workspace_unique ON auth_user(workspaceId)');
  return betterAuth(options);
}
