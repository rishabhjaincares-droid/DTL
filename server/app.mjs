import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { openDatabase } from './database.mjs';
import { ApiError, requireThat } from './validation.mjs';
import { createAuthentication } from './auth.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
function bodyOf(request, maxBytes = 1024 * 1024) {
  return new Promise((resolve,reject)=>{
    let size=0;const chunks=[];let oversized=false;
    request.on('data',chunk=>{size+=chunk.length;if(size>maxBytes){if(!oversized)reject(new ApiError(413,'Request body is too large.'));oversized=true;return;}if(!oversized)chunks.push(chunk);});
    request.on('end',()=>{if(oversized)return;try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{reject(new ApiError(400,'Invalid JSON body.'));}});
    request.on('error',reject);
  });
}
export function createApp({filename,allowDemo=false,origins=['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4173','http://localhost:4173'],plannerOptions}={}) {
  const store=openDatabase(filename??':memory:',{plannerOptions});
  let auth;
  const ready=createAuthentication(store,origins).then(value=>{auth=value;});
  const rate=new Map();
  const send=(response,status,payload)=>{
    response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
    response.end(JSON.stringify(payload));
  };
  const server=createServer(async(request,response)=>{
    try {
      await ready;
      const url=new URL(request.url,'http://127.0.0.1');
      if(request.method==='GET'&&url.pathname==='/api/health') return send(response,200,{ok:true,database:'sqlite',mode:'authenticated'});
      if(!url.pathname.startsWith('/api/')) throw new ApiError(404,'API route not found.');
      if(['POST','PATCH','PUT','DELETE'].includes(request.method)) {
        requireThat(origins.includes(request.headers.origin),'Request origin is not allowed.',403);
        requireThat(request.headers['content-type']?.split(';')[0]==='application/json','Use application/json.',415);
      }
      if(url.pathname.startsWith('/api/auth/')) {
        const route=url.pathname.slice('/api/auth/'.length);
        requireThat(request.method==='POST'&&['sign-up/email','sign-in/email','sign-out'].includes(route)||request.method==='GET'&&['get-session','ok'].includes(route),'Auth route not found.',404);
        const headers=new Headers();
        for(const [key,value] of Object.entries(request.headers))if(value)headers.set(key,Array.isArray(value)?value.join(','):value);
        headers.set('x-scholarly-ip',request.socket.remoteAddress??'127.0.0.1');
        const body=request.method==='POST'?JSON.stringify(await bodyOf(request)):undefined;
        const result=await auth.handler(new Request(new URL(request.url,process.env.BETTER_AUTH_URL??origins[0]),{method:request.method,headers,body}));
        response.statusCode=result.status;
        for(const [key,value] of result.headers)if(key!=='set-cookie')response.setHeader(key,value);
        const cookies=result.headers.getSetCookie();if(cookies.length)response.setHeader('Set-Cookie',cookies);
        response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');
        response.end(await result.text());return;
      }
      if(allowDemo&&request.method==='POST'&&url.pathname==='/api/demo/session') {
        const address=request.socket.remoteAddress;
        const previous=rate.get(address);const now=Date.now();const bucket=previous&&now-previous.start<60000?previous:{start:now,count:0};
        bucket.count++;rate.set(address,bucket);requireThat(bucket.count<=120,'Too many session requests. Try again shortly.',429);
        const body=await bodyOf(request);
        requireThat(body&&['Student','Teacher'].includes(body.role),'Choose Student or Teacher.');
        const userId=body.role==='Teacher'?'MC':body.studentId??'CS2401';
        requireThat(typeof userId==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(userId),'Invalid demo identity.');
        const user=store.db.prepare('SELECT * FROM users WHERE id=? AND role=?').get(userId,body.role);
        requireThat(user,'Unknown demo identity.');
        const token=randomBytes(32).toString('hex');
        store.db.prepare('DELETE FROM sessions WHERE expires<?').run(now);
        store.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),user.id,now+24*60*60*1000);
        return send(response,201,{token,user:{id:user.id,name:user.name,role:user.role},mode:'local-demo'});
      }
      const match=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization??'');
      const headers=new Headers();if(request.headers.cookie)headers.set('cookie',request.headers.cookie);
      const session=await auth.api.getSession({headers});
      const user=session?store.db.prepare('SELECT * FROM users WHERE id=?').get(session.user.workspaceId):allowDemo&&match?store.db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').get(hash(match[1]),Date.now()):null;
      requireThat(user,'Sign in to access your workspace.',401);
      if(request.method==='GET'&&url.pathname==='/api/workspace') return send(response,200,store.snapshot(user));
      if(request.method==='PATCH'&&url.pathname==='/api/workspace') return send(response,200,store.update(user,await bodyOf(request)));
      if(request.method==='GET'&&url.pathname==='/api/planner') return send(response,200,store.planner.get(user));
      if(request.method==='POST'&&url.pathname==='/api/planner/generate') return send(response,200,await store.planner.generate(user,store.snapshot(user),await bodyOf(request)));
      if(request.method==='PUT'&&url.pathname==='/api/planner/preferences') return send(response,200,store.planner.updatePreferences(user,await bodyOf(request)));
      if(request.method==='PATCH'&&url.pathname.startsWith('/api/planner/blocks/')) {
        const blockId=decodeURIComponent(url.pathname.slice('/api/planner/blocks/'.length));
        return send(response,200,store.planner.updateBlock(user,blockId,await bodyOf(request)));
      }
      if(request.method==='GET'&&url.pathname==='/api/courses') return send(response,200,store.courses.getCourses(user));
      if(request.method==='POST'&&url.pathname==='/api/courses/join') {
        const body=await bodyOf(request);
        return send(response,200,store.courses.requestJoin(user,body?.code));
      }
      if(request.method==='GET'&&url.pathname==='/api/courses/pending') return send(response,200,store.courses.getPendingRequests(user));
      if(request.method==='POST'&&url.pathname==='/api/courses/respond') {
        const body=await bodyOf(request);
        return send(response,200,store.courses.respondRequest(user,body));
      }
      if(request.method==='POST'&&url.pathname==='/api/courses/regenerate-code') {
        const body=await bodyOf(request);
        return send(response,200,store.courses.regenerateCode(user,body?.courseId));
      }
      if(request.method==='POST'&&url.pathname==='/api/courses/toggle-open') {
        const body=await bodyOf(request);
        return send(response,200,store.courses.toggleOpen(user,body?.courseId,body?.isOpen));
      }
      if(request.method==='POST'&&url.pathname==='/api/courses/create') {
        const body=await bodyOf(request);
        return send(response,201,store.courses.createCourse(user,body));
      }
      if(request.method==='GET'&&url.pathname==='/api/materials') return send(response,200,store.materials.listMaterials(user));
      if(request.method==='POST'&&url.pathname==='/api/materials') {
        const addr=request.socket.remoteAddress??'anon';
        const matKey='mat:'+user.id;const now2=Date.now();
        const prev2=rate.get(matKey);const bucket2=prev2&&now2-prev2.start<60000?prev2:{start:now2,count:0};
        bucket2.count++;rate.set(matKey,bucket2);requireThat(bucket2.count<=20,'Too many uploads. Try again in a minute.',429);
        const body=await bodyOf(request, 12 * 1024 * 1024);
        return send(response,201,store.materials.uploadMaterial(user,body));
      }
      if(request.method==='DELETE'&&url.pathname.startsWith('/api/materials/')) {
        const materialId=decodeURIComponent(url.pathname.slice('/api/materials/'.length));
        return send(response,200,store.materials.deleteMaterial(user,materialId));
      }
      if(request.method==='GET'&&url.pathname.startsWith('/api/materials/')&&url.pathname.endsWith('/download')) {
        const materialId=decodeURIComponent(url.pathname.slice('/api/materials/'.length,-'/download'.length));
        const file=store.materials.downloadMaterial(user,materialId);
        response.writeHead(200,{
          'Content-Type':file.mimeType,
          'Content-Disposition':`attachment; filename="${file.fileName.replace(/[^\x20-\x7E]/g,'_').replace(/["\\]/g,'_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          'Content-Length':file.content.length,
          'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff',
          'Cross-Origin-Resource-Policy':'same-origin'
        });
        response.end(file.content);
        return;
      }
      if(allowDemo&&match&&request.method==='DELETE'&&url.pathname==='/api/demo/session') {
        store.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(match[1]));
        return send(response,200,{ok:true});
      }
      throw new ApiError(404,'API route not found.');
    } catch(error) {
      if(!(error instanceof ApiError)) console.error('API request failed:',error);
      if(!response.headersSent)send(response,error instanceof ApiError?error.status:500,{error:error instanceof ApiError?error.message:'The server could not complete this request.'});
    }
  });
  server.requestTimeout=15000;server.headersTimeout=10000;
  return {server,store,get auth(){return auth;},ready,async close(){await ready;await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));store.close();}};
}
