import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {}

import { createApp } from './app.mjs';

const externalUrl = process.env.BETTER_AUTH_URL ?? process.env.RENDER_EXTERNAL_URL;
if (
  process.env.NODE_ENV === 'production' &&
  ((process.env.BETTER_AUTH_SECRET?.length ?? 0) < 32 || !externalUrl?.startsWith('https://'))
) {
  throw new Error('Production authentication requires a 32+ character BETTER_AUTH_SECRET and an HTTPS BETTER_AUTH_URL (or RENDER_EXTERNAL_URL).');
}

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const filename = process.env.SCHOLARLY_DB_PATH ?? resolve(projectRoot, 'data', 'scholarly.sqlite');
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001);
const host = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const allowDemo = process.env.ALLOW_DEMO === 'true';
const distDir = resolve(projectRoot, 'dist');
const staticDir = existsSync(resolve(distDir, 'index.html')) ? distDir : undefined;

const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map(v => v.trim())
  .filter(Boolean);
const origins = externalUrl
  ? Array.from(new Set([new URL(externalUrl).origin, ...extraOrigins]))
  : undefined;

const app = createApp({
  filename,
  databaseUrl: process.env.DATABASE_URL,
  allowDemo,
  staticDir,
  ...(origins ? { origins } : {})
});
await app.ready;
app.server.listen(port, host, () =>
  console.log(`Scholarly server: http://${host}:${port} (db=${app.store.dialect}, static=${Boolean(staticDir)}, demo=${allowDemo})`)
);
app.server.on('error', error => {
  console.error(error.message);
  app.store.close();
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    app.close().then(() => process.exit(0)).catch(() => process.exit(1));
  });
}
