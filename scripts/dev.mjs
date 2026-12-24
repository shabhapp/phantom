import { spawn } from 'node:child_process';

const env = { ...process.env, DEV_FALLBACK_COUNTRY: process.env.DEV_FALLBACK_COUNTRY || 'EG' };
const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
const a = run('node', ['server/index.js']);
const b = run('npx', ['vite']);
const stop = () => { a.kill(); b.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
