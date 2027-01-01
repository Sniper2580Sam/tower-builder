// Reads and claims items in TASKS.md.
//   npm run task list
//   npm run task claim 1.1
//   npm run task release 1.1
//   npm run task done 1.1      once a brother has played it and is happy
// A claim is a small pull request that changes one status line on main. Its branch name is the lock:
// GitHub only lets one person create claim-1.1, so two Claudes can't both get the item.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUS = /^(To do|In progress, [^,]+, \d{4}-\d{2}-\d{2}|Ready to play, \d{4}-\d{2}-\d{2}|Done, \d{4}-\d{2}-\d{2})$/;

export function parse(text) {
  return text.replace(/\r/g, '').split(/^### /m).slice(1).map((block) => {
    const [, id, title] = /^(\S+) (.+)/.exec(block) ?? [];
    const field = (name) => new RegExp(`^- ${name}: (.+)$`, 'm').exec(block)?.[1].trim() ?? '';
    const needs = field('Needs');
    return {
      id, title, status: field('Status'), area: field('Area'), tryIt: field('Try'),
      needs: needs === 'nothing' ? [] : needs.split(',').map((n) => n.trim()),
    };
  });
}

/** Built and reviewed. Others can build on it, even if the brothers haven't played it yet. */
const isBuilt = (item) => /^(Done|Ready to play)/.test(item?.status ?? '');
export const waitingOn = (item, items) => item.needs.filter((id) => !isBuilt(items.find((i) => i.id === id)));

/** Returns a list of problems. Empty means the file is fine. */
export function problems(items) {
  const found = [];
  const ids = items.map((i) => i.id);
  for (const item of items) {
    if (!/^\d+\.\d+$/.test(item.id ?? '')) found.push(`Bad item heading: ${item.id} ${item.title}`);
    if (ids.indexOf(item.id) !== ids.lastIndexOf(item.id)) found.push(`${item.id} is used twice`);
    if (!STATUS.test(item.status)) found.push(`${item.id} has a bad status: "${item.status}"`);
    if (item.status.startsWith('Ready') && !item.tryIt) found.push(`${item.id} is ready to play but has no "- Try:" line`);
    if (!item.area) found.push(`${item.id} has no area`);
    for (const need of item.needs) if (!ids.includes(need)) found.push(`${item.id} needs "${need}", which doesn't exist`);
    const waiting = waitingOn(item, items);
    if (item.status !== 'To do' && waiting.length) found.push(`${item.id} was started before ${waiting.join(', ')} was done`);
  }
  return found;
}

/** What one brother still has to answer, or everything if there's no name. They're listed in TASKS.md under "Questions for the brothers". */
export const questionsFor = (text, name = '') =>
  (/^## Questions for the brothers\r?\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text)?.[1] ?? '').split(/\r?\n/).filter((line) => line.startsWith(`- **${name}`)).map((line) => line.slice(2).replaceAll('**', ''));

/** Changes one status line and nothing else. */
export function setStatus(text, id, status) {
  const heading = new RegExp(`(^### ${id.replace('.', '\\.')} [^\\n]*\\n\\n- Status: )[^\\r\\n]*`, 'm');
  if (!heading.test(text)) throw new Error(`No item ${id} in TASKS.md`);
  return text.replace(heading, (_, start) => start + status);
}

function stop(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args, { input, env, allowFail } = {}) {
  const r = spawnSync(command, args, { input, encoding: 'utf8', env: { ...process.env, ...env } });
  if (r.error) stop(`${command} didn't run: ${r.error.message}`);
  if (r.status !== 0 && !allowFail) stop(`${command} ${args.slice(0, 3).join(' ')} failed:\n${r.stderr || r.stdout}`);
  return { ok: r.status === 0, out: r.stdout.trim(), raw: r.stdout, err: r.stderr.trim() };
}

const git = (...args) => run('git', args).out;
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

function readMain() {
  git('fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main');
  return run('git', ['show', 'origin/main:TASKS.md']).raw;
}

/** Puts a status change on main through a pull request, without touching your working files. */
async function publish({ id, text, title, branch, repo }) {
  const dir = mkdtempSync(join(tmpdir(), 'tasks-'));
  const env = { GIT_INDEX_FILE: join(dir, 'index') };
  run('git', ['read-tree', 'origin/main'], { env });
  const blob = run('git', ['hash-object', '-w', '--stdin'], { input: text }).out;
  run('git', ['update-index', '--cacheinfo', `100644,${blob},TASKS.md`], { env });
  const tree = run('git', ['write-tree'], { env }).out;
  rmSync(dir, { recursive: true, force: true });
  const commit = git('commit-tree', tree, '-p', 'origin/main', '-m', title);

  const push = run('git', ['push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`], { allowFail: true });
  if (!push.ok) {
    if (/rejected|exists/.test(push.err)) stop(`Not yours: someone else is changing ${id} right now. Run the list again in a minute.`);
    stop(`Could not push:\n${push.err}`);
  }

  const api = (method, path, fields = {}) => {
    const flags = Object.entries(fields).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
    const r = run('gh', ['api', '--method', method, `repos/${repo}/${path}`, ...flags], { allowFail: true });
    return r.ok ? JSON.parse(r.out || '{}') : null;
  };
  const giveUp = (number, why) => {
    if (number) api('PATCH', `pulls/${number}`, { state: 'closed' });
    run('git', ['push', '--quiet', 'origin', '--delete', branch], { allowFail: true });
    stop(why);
  };

  const pull = api('POST', 'pulls', { title, head: branch, base: 'main', body: 'Updates one status in TASKS.md. Nothing changes in the game.' });
  if (!pull) giveUp(null, 'Could not open the pull request.');
  console.log(`${title}: waiting for the check on #${pull.number}`);
  for (let tries = 0; tries < 60; tries++) {
    await wait(5);
    const now = api('GET', `pulls/${pull.number}`);
    if (now?.merged) return;
    if (now?.state === 'closed') giveUp(null, `#${pull.number} was closed, so nothing changed.`);
    if (now?.mergeable_state === 'dirty') giveUp(pull.number, `Not yours: ${id} changed on main first. Run the list again.`);
    if (now?.mergeable_state !== 'blocked' && api('PUT', `pulls/${pull.number}/merge`, { merge_method: 'squash', sha: commit })?.merged) return;
  }
  giveUp(pull.number, `The check on #${pull.number} didn't pass in five minutes, so nothing changed.`);
}

async function main([command = 'list', id]) {
  const text = readMain();
  const items = parse(text);

  if (command === 'list') {
    for (const item of items) {
      const waiting = waitingOn(item, items);
      const state = item.status !== 'To do' ? item.status : waiting.length ? `Waiting for ${waiting.join(', ')}` : 'FREE';
      console.log(`${item.id}  ${item.title}  [${item.area}]  ${state}`);
    }
    const questions = questionsFor(text);
    if (questions.length) console.log(['', 'Ask your brother the ones with his name on, before you build anything else:', ...questions].join('\n'));
    return;
  }

  const item = items.find((i) => i.id === id);
  if (!['claim', 'release', 'done'].includes(command)) stop('Use: list, claim <item>, release <item> or done <item>');
  if (!item) stop(`There's no item ${id ?? '(none given)'} in TASKS.md.`);

  const { owner, repo, names } = JSON.parse(readFileSync(new URL('../infra/github.json', import.meta.url), 'utf8'));
  const { login } = JSON.parse(run('gh', ['api', 'user']).out);
  const me = names[login] ?? login;
  const today = new Date().toISOString().slice(0, 10);
  const target = { id, repo: `${owner}/${repo}`, branch: `claim-${id}` };

  if (command === 'claim') {
    if (item.status !== 'To do') stop(`Not yours: ${id} is "${item.status}".`);
    if (item.area === 'Playtest') stop(`${id} is for both brothers to play, not for Claude to build.`);
    const waiting = waitingOn(item, items);
    if (waiting.length) stop(`${id} can't start until ${waiting.join(', ')} is done.`);
    await publish({ ...target, title: `Claim ${id} for ${me}`, text: setStatus(text, id, `In progress, ${me}, ${today}`) });
    readMain();
    console.log(`${id} is yours. Start your work branch from the latest origin/main.`);
    const questions = questionsFor(text, me);
    if (questions.length) console.log([`Before you build it, ask ${me} these, from TASKS.md:`, ...questions].join('\n'));
  } else if (command === 'done') {
    const played = item.status.startsWith('Ready to play') || (item.area === 'Playtest' && item.status === 'To do');
    if (!played || waitingOn(item, items).length) stop(`${id} isn't ready to play yet: it's "${item.status}".`);
    await publish({ ...target, title: `${id} played and done`, text: setStatus(text, id, `Done, ${today}`) });
    console.log(`${id} is done.`);
  } else {
    if (!item.status.startsWith('In progress')) stop(`${id} isn't in progress.`);
    if (!item.status.startsWith(`In progress, ${me},`) && !process.argv.includes('--force')) {
      stop(`${id} is "${item.status}", not yours. If the brothers agree to release it, add --force.`);
    }
    await publish({ ...target, title: `Release ${id}`, text: setStatus(text, id, 'To do') });
    console.log(`${id} is free again.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2).filter((a) => !a.startsWith('--')));
