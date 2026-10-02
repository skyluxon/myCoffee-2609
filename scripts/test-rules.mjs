// Firestore 에뮬레이터를 띄우고 보안 규칙 테스트를 실행한 뒤 에뮬레이터를 확실히 종료한다.
// (Windows에서는 `firebase emulators:exec`가 끝나도 에뮬레이터 java 프로세스가 남아 포트를 막는다)
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';

const HOST = '127.0.0.1';
const PORT = 8080;
const isWin = process.platform === 'win32';

function portOpen() {
  return new Promise((resolve) => {
    const socket = net.connect(PORT, HOST);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

async function waitForPort(timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await portOpen()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function killTree(child) {
  if (child.exitCode !== null) return;
  if (isWin) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-child.pid, 'SIGTERM');
}

if (await portOpen()) {
  console.error(`포트 ${PORT}을(를) 이미 다른 프로세스가 쓰고 있어요. 남아 있는 에뮬레이터를 종료한 뒤 다시 실행하세요.`);
  process.exit(1);
}

const emulator = spawn(
  'firebase',
  ['emulators:start', '--only', 'firestore', '--project', 'demo-mycoffee'],
  { shell: isWin, detached: !isWin, stdio: ['ignore', 'pipe', 'inherit'] },
);
emulator.stdout.on('data', () => {}); // 로그는 firestore-debug.log에 남는다

let code = 1;
try {
  if (!(await waitForPort(60_000))) throw new Error('에뮬레이터가 60초 안에 시작되지 않았어요.');
  const result = spawnSync('npx', ['vitest', 'run', 'tests/rules'], {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, FIRESTORE_EMULATOR_HOST: `${HOST}:${PORT}` },
  });
  code = result.status ?? 1;
} catch (e) {
  console.error(e.message);
} finally {
  killTree(emulator);
}
process.exit(code);
