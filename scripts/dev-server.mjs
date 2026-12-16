import { existsSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { resolve } from 'node:path';

const serverEntry = resolve('dist/zomoto/server/server.mjs');
const forceBuild = process.argv.includes('--build');

if (forceBuild || !existsSync(serverEntry)) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const buildResult = spawnSync(npmCmd, ['run', 'build'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
}

const child = spawn(process.execPath, [serverEntry], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
