import chokidar from 'chokidar';
import { spawn } from 'node:child_process';

let building = false;
let pending = false;
let server = null;

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit', shell: false });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function buildOnce() {
  if (building) {
    pending = true;
    return;
  }
  building = true;
  try {
    await run('node', ['scripts/build.mjs']);
  } finally {
    building = false;
    if (pending) {
      pending = false;
      await buildOnce();
    }
  }
}

function startServer() {
  if (server) return;
  server = spawn('node', ['scripts/serve.mjs'], { stdio: 'inherit', shell: false });
  server.on('exit', () => {
    server = null;
  });
}

await buildOnce();
startServer();

const watcher = chokidar.watch(['content', 'templates', 'static'], {
  ignoreInitial: true
});

watcher.on('all', async () => {
  try {
    await buildOnce();
  } catch (e) {
    console.error(e?.message || e);
  }
});

process.on('SIGINT', async () => {
  await watcher.close();
  server?.kill('SIGINT');
  process.exit(0);
});

