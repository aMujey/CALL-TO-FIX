/**
 * Startup for cPanel / DirectAdmin "Setup Node.js App" (CloudLinux + Passenger).
 * Passenger loads ../app.js, which requires this file.
 *  1. Starts the API as a child process on a private local port (prepares the database first).
 *  2. Runs the web app in this process; Passenger attaches it to the public domain.
 */
'use strict';
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const API_DIR = path.join(ROOT, 'api');
const WEB_DIR = path.join(ROOT, 'web', 'apps', 'web');
const API_PORT = process.env.API_PORT || '48731';
const LOG = path.join(ROOT, '..', 'logs');
fs.mkdirSync(LOG, { recursive: true });

const env = { ...process.env, NODE_ENV: 'production' };
const site = (env.PUBLIC_WEB_URL || '').replace(/\/$/, '');
env.WEB_ORIGINS = env.WEB_ORIGINS || site;
env.COOKIE_SECURE = env.COOKIE_SECURE || 'true';
// The database can be given as DB_NAME / DB_USER / DB_PASSWORD (easier in the panel: no URL encoding)
// instead of DATABASE_URL (they win if both are set). On the hosting server MariaDB is reached through its local socket.
if (env.DB_NAME && env.DB_USER) {
  const sock = env.DB_SOCKET || ['/var/lib/mysql/mysql.sock', '/run/mysqld/mysqld.sock'].find((p) => fs.existsSync(p));
  const host = env.DB_HOST || 'localhost';
  const auth = `${encodeURIComponent(env.DB_USER)}:${encodeURIComponent(env.DB_PASSWORD || '')}`;
  env.DATABASE_URL = `mysql://${auth}@${host}:${env.DB_PORT || 3306}/${encodeURIComponent(env.DB_NAME)}` + (sock && host === 'localhost' ? `?socket=${encodeURIComponent(sock)}` : '');
}
env.STORAGE_LOCAL_DIR = env.STORAGE_LOCAL_DIR || path.join(ROOT, '..', 'uploads');

function log(msg) {
  fs.appendFileSync(path.join(LOG, 'startup.log'), `[${new Date().toISOString()}] ${msg}\n`);
}

function prepareDatabase() {
  const run = (script, extra = {}) => {
    const r = spawnSync(process.execPath, [script], { cwd: API_DIR, env: { ...env, ...extra }, encoding: 'utf8' });
    log(`${script}: ${(r.stdout || '').trim()} ${(r.stderr || '').trim()}`.trim());
    if (r.status !== 0) throw new Error(`${script} failed (see logs/startup.log)`);
  };
  run('dist/scripts/migrate.js');
  run('dist/prisma/seed.js');
  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) run('dist/scripts/create-admin.js', { ADMIN_SKIP_IF_EXISTS: 'true' });
}

let api;
function startApi() {
  const out = fs.openSync(path.join(LOG, 'api.log'), 'a');
  api = spawn(process.execPath, ['dist/src/main.js'], { cwd: API_DIR, env: { ...env, PORT: API_PORT, HOST: '127.0.0.1' }, stdio: ['ignore', out, out] });
  api.on('exit', (code) => {
    log(`API stopped (code ${code}); restarting in 5 s`);
    setTimeout(startApi, 5000);
  });
}
const stop = () => { if (api) { api.removeAllListeners('exit'); api.kill(); } process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// If this process dies for any reason, don't leave the API running on its own.
process.on('exit', () => { if (api) api.kill(); });

try {
  if (!env.DATABASE_URL || !env.JWT_SECRET) throw new Error('Set DB_NAME, DB_USER, DB_PASSWORD and JWT_SECRET in the Node.js app environment variables');
  prepareDatabase();
  startApi();
  log(`API starting on 127.0.0.1:${API_PORT}`);
} catch (e) {
  log(`Startup error: ${e.message}`);
}

// Web app (Next.js standalone server). Passenger takes over its listen() call.
process.env.NODE_ENV = 'production';
// Public pages fetch the API from the server side at request time.
process.env.API_INTERNAL_URL = process.env.API_INTERNAL_URL || `http://127.0.0.1:${API_PORT}`;
process.chdir(WEB_DIR);
require(path.join(WEB_DIR, 'server.js'));
