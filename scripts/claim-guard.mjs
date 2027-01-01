// Stops anyone changing the game without claiming an item in TASKS.md first.
//   node scripts/claim-guard.mjs edit   runs before Claude edits a file (.claude/settings.json)
//   node scripts/claim-guard.mjs pr     runs on every pull request (.github/workflows/game.yml)
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './tasks.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The game itself. Rules, tools, the design and the task list can change without a claim. */
export const isGameFile = (path) => /^(src\/|index\.html$)/.test(path.replaceAll('\\', '/'));
export const claimsOf = (text, name) => parse(text).filter((item) => item.status.startsWith(`In progress, ${name},`));

function run(command, ...args) {
  const r = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout : null;
}

/** Returns what's wrong, or null if the work is claimed. */
function unclaimed(login) {
  const { names } = JSON.parse(readFileSync(new URL('../infra/github.json', import.meta.url), 'utf8'));
  const name = names[login] ?? login;
  const tasks = run('git', 'show', 'origin/main:TASKS.md');
  // If the list can't be read, don't get in the way. The pull request check still will.
  if (tasks === null || claimsOf(tasks, name).length) return null;
  return `${name} hasn't claimed an item. Claim it before doing anything else: npm run task claim <item>. If it isn't in TASKS.md yet, add it first.`;
}

function guardEdit() {
  const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
  const path = input?.file_path;
  if (!path || !isGameFile(relative(root, path))) return;
  const user = run('gh', 'api', 'user');
  const problem = user && unclaimed(JSON.parse(user).login);
  if (!problem) return;
  console.error(problem);
  process.exit(2);
}

function guardPullRequest() {
  // Undoing a bad merge has to be quick.
  if (process.env.BRANCH?.startsWith('revert-')) return;
  const changed = run('git', 'diff', '--name-only', 'origin/main', 'HEAD');
  if (changed === null) throw new Error('Could not compare with main');
  if (!changed.split('\n').some(isGameFile)) return;
  const problem = unclaimed(process.env.AUTHOR);
  if (!problem) return;
  console.error(`This changes the game, but ${problem}`);
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) ({ edit: guardEdit, pr: guardPullRequest })[process.argv[2]]();
