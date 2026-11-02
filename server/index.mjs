import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';

if(process.env.NODE_ENV==='production') throw new Error('Demo identity switching is local development only. Add real authentication before production deployment.');
const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const filename=process.env.SCHOLARLY_DB_PATH??resolve(projectRoot,'data','scholarly.sqlite');
const port=Number(process.env.API_PORT??3001);
const app=createApp({filename});
app.server.listen(port,'127.0.0.1',()=>console.log(`Scholarly API: http://127.0.0.1:${port} (SQLite, local demo sessions)`));
app.server.on('error',error=>{console.error(error.message);app.store.close();process.exitCode=1;});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close().then(()=>process.exit(0)).catch(()=>process.exit(1));});
