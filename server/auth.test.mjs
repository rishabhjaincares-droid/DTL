import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.mjs';
import { invitationHash } from './auth.mjs';

const origin='http://127.0.0.1:5173';
const password='Test-only long passphrase 2049!';
async function setup(t,filename,extra={}) {
  const app=createApp({filename,...extra});await app.ready;
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+app.server.address().port;
  let cookie='';let closed=false;
  const close=async()=>{if(!closed){closed=true;await app.close();}};t.after(close);
  async function call(path,body,options={}) {
    const response=await fetch(base+path,{method:options.method??(body===undefined?'GET':'POST'),headers:{Origin:options.origin??origin,...(body===undefined?{}:{'Content-Type':'application/json'}),Cookie:options.cookie??cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const cookies=response.headers.getSetCookie();if(cookies.length)cookie=cookies.map(value=>value.split(';')[0]).join('; ');
    return {status:response.status,data:await response.json(),cookies};
  }
  const signup=(email='student@example.test',extra={})=>call('/api/auth/sign-up/email',{name:'Test Student',email,password,...extra});
  const invite=(email,id)=>{const code=randomBytes(24).toString('base64url');app.store.db.prepare('INSERT INTO auth_invitations VALUES(?,?,?,?)').run(invitationHash(code),email,id,Date.now()+60000);return code;};
  return {app,call,signup,invite,close,get cookie(){return cookie;}};
}

test('signup hashes passwords, issues HttpOnly cookies, and creates an isolated student workspace',async t=>{
  const f=await setup(t);const result=await f.signup('new@example.test',{role:'Teacher',workspaceId:'MC'});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert(result.cookies.some(cookie=>/HttpOnly/i.test(cookie)&&/SameSite=Lax/i.test(cookie)));
  const state=await f.call('/api/workspace');assert.equal(state.status,200);
  assert.equal(state.data.user.role,'Student');assert.notEqual(state.data.user.id,'MC');
  assert.equal(state.data.deadlines.length,0);assert.equal(state.data.academics.students.length,1);
  assert.equal(state.data.academics.students[0].totalPossible,0);
  const account=f.app.store.db.prepare('SELECT password FROM auth_account').get();
  assert(account.password&&account.password!==password&&!account.password.includes(password));
  assert.equal((await f.call('/api/demo/session',{role:'Teacher'})).status,404);
});

test('login validates credentials and logout revokes the old session on the server',async t=>{
  const f=await setup(t);await f.signup();
  const oldCookie=f.cookie;
  assert.equal((await f.call('/api/auth/sign-out',{})).status,200);
  assert.equal((await f.call('/api/workspace',undefined,{cookie:oldCookie})).status,401);
  assert.equal((await f.call('/api/auth/sign-in/email',{email:'student@example.test',password:'wrong password'})).status,401);
  const login=await f.call('/api/auth/sign-in/email',{email:'student@example.test',password});
  assert.equal(login.status,200);assert.equal((await f.call('/api/workspace')).status,200);
  assert.equal((await f.call('/api/workspace',undefined,{cookie:''})).status,401);
});

test('email-bound invitations connect existing records and cannot be reused or forged',async t=>{
  const f=await setup(t);const code=f.invite('teacher@example.test','MC');
  assert.equal((await f.signup('other@example.test',{invitationCode:code})).status,400);
  const teacher=await f.signup('teacher@example.test',{invitationCode:code});
  assert.equal(teacher.status,200,JSON.stringify(teacher.data));
  const state=await f.call('/api/workspace');assert.equal(state.data.user.id,'MC');assert.equal(state.data.user.role,'Teacher');
  assert.equal(state.data.assessments.length,6);
  assert.equal((await f.signup('teacher@example.test',{invitationCode:code})).status,422);
  assert.equal((await f.signup('forged@example.test',{invitationCode:'invalid-code'})).status,400);
});

test('new accounts are separate and a student session cannot write teacher resources',async t=>{
  const f=await setup(t);await f.signup('one@example.test');const first=(await f.call('/api/workspace')).data;
  const code=f.invite('alex@example.test','CS2401');
  await f.call('/api/auth/sign-out',{});assert.equal((await f.signup('alex@example.test',{invitationCode:code})).status,200);
  const alex=(await f.call('/api/workspace')).data;
  assert.equal(alex.user.id,'CS2401');assert.notEqual(first.user.id,alex.user.id);
  assert.equal(alex.academics.students.length,1);assert.equal(alex.academics.students[0].totalPossible,750);
  assert.equal((await f.call('/api/workspace',{revision:alex.revision,changes:{tasks:[]}},{method:'PATCH'})).status,403);
});

test('weak passwords, untrusted origins, expired invitations and sessions are rejected',async t=>{
  const f=await setup(t);
  assert.equal((await f.signup('weak@example.test',{password:'short'})).status,400);
  assert.equal((await f.call('/api/auth/sign-up/email',{name:'Blocked',email:'blocked@example.test',password},{origin:'https://untrusted.example'})).status,403);
  const code=f.invite('expired@example.test','MC');f.app.store.db.prepare('UPDATE auth_invitations SET expires=0').run();
  assert.equal((await f.signup('expired@example.test',{invitationCode:code})).status,400);
  assert.equal((await f.signup()).status,200);
  f.app.store.db.prepare('UPDATE auth_session SET expiresAt=?').run(Date.now()-1000);
  assert.equal((await f.call('/api/workspace')).status,401);
});

test('accounts and signed sessions survive a server restart',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'scholarly-auth-'));
  const filename=join(directory,'auth.sqlite');const f=await setup(t,filename);await f.signup();
  const savedCookie=f.cookie;const id=(await f.call('/api/workspace')).data.user.id;await f.close();
  const next=await setup(t,filename);t.after(async()=>{await next.close();await rm(directory,{recursive:true,force:true});});assert.equal((await next.call('/api/workspace',undefined,{cookie:savedCookie})).data.user.id,id);
  assert.equal((await next.call('/api/auth/sign-in/email',{email:'student@example.test',password})).status,200);
});

test('repeated invalid logins are rate limited',async t=>{
  const f=await setup(t);
  const statuses=[];
  for(let i=0;i<7;i++)statuses.push((await f.call('/api/auth/sign-in/email',{email:'missing@example.test',password})).status);
  assert(statuses.includes(429));
});

test('forgot and reset password updates credentials and invalidates old password',async t=>{
  let capturedToken='';
  const f=await setup(t,undefined,{authOptions:{onResetPassword:({token})=>{capturedToken=token;}}});
  assert.equal((await f.signup('reset-user@example.test')).status,200);
  const req=await f.call('/api/auth/request-password-reset',{email:'reset-user@example.test',redirectTo:origin+'/#Reset'});
  assert.equal(req.status,200);
  assert(capturedToken.length>10);
  const newPassword='Brand-new-secure-password-2026!';
  const reset=await f.call('/api/auth/reset-password',{newPassword,token:capturedToken});
  assert.equal(reset.status,200);
  assert.equal((await f.call('/api/auth/sign-in/email',{email:'reset-user@example.test',password})).status,401);
  assert.equal((await f.call('/api/auth/sign-in/email',{email:'reset-user@example.test',password:newPassword})).status,200);
  assert.equal((await f.call('/api/auth/reset-password',{newPassword:'Another-long-password-2026!',token:capturedToken})).status,400);
});
