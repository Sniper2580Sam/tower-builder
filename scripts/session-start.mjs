// Runs at the start of every Claude Code session, so a fresh cloud copy is ready to use.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

if (!existsSync('node_modules')) {
  const result = spawnSync('npm ci --no-audit --no-fund', { shell: true, encoding: 'utf8' });
  console.log(result.status === 0 ? 'Packages installed.' : `npm ci failed:\n${result.stderr}`);
}
