import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

try {
  process.loadEnvFile();
} catch {}

const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
const api=spawn(process.execPath,['--watch',resolve(root,'server/index.mjs')],{cwd:root,stdio:'inherit',windowsHide:true});
const web=spawn(process.execPath,[resolve(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort',...args],{cwd:root,stdio:'inherit',windowsHide:true});
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;api.kill();web.kill();process.exitCode=code;}
api.on('exit',code=>stop(code??0));web.on('exit',code=>stop(code??0));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>stop());
