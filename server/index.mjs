import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {}

import { createApp } from './app.mjs';

if(process.env.NODE_ENV==='production'&&((process.env.BETTER_AUTH_SECRET?.length??0)<32||!process.env.BETTER_AUTH_URL?.startsWith('https://'))) throw new Error('Production authentication requires a 32+ character BETTER_AUTH_SECRET and an HTTPS BETTER_AUTH_URL.');
const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const filename=process.env.SCHOLARLY_DB_PATH??resolve(projectRoot,'data','scholarly.sqlite');
const port=Number(process.env.API_PORT??3001);
const app=createApp({filename,...(process.env.BETTER_AUTH_URL?{origins:[new URL(process.env.BETTER_AUTH_URL).origin]}:{})});
await app.ready;
app.server.listen(port,'127.0.0.1',()=>console.log(`Scholarly API: http://127.0.0.1:${port} (SQLite, authenticated sessions)`));
app.server.on('error',error=>{console.error(error.message);app.store.close();process.exitCode=1;});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close().then(()=>process.exit(0)).catch(()=>process.exit(1));});
