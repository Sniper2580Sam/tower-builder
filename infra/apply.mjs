// Makes GitHub match infra/github.json.
// Runs in GitHub Actions (.github/workflows/infra.yml) with the owner's INFRA_TOKEN secret.
// Without --apply it only shows what would change. Safe to run again at any time.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'infra/github.json'), 'utf8'));
const applying = process.argv.includes('--apply');
const slug = `${config.owner}/${config.repo}`;
let changes = 0;

function fail(message) {
  console.error(`\nStopped: ${message}`);
  process.exit(1);
}

function run(command, args, { input, allowFail = false } = {}) {
  const result = spawnSync(command, args, { cwd: root, input, encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') fail(`${command} is not installed.`);
  if (result.error) fail(`${command}: ${result.error.message}`);
  if (result.status !== 0 && !allowFail) fail(`${command} ${args.join(' ')}\n${result.stderr || result.stdout}`);
  return { ok: result.status === 0, out: (result.stdout ?? '').trim(), err: (result.stderr ?? '').trim() };
}

/** Returns the JSON, or null if it isn't there. Other errors stop the run. */
function api(method, path, body) {
  const args = ['api', '--method', method, path];
  if (body) args.push('--input', '-');
  const result = run('gh', args, { input: body && JSON.stringify(body), allowFail: true });
  if (result.ok) return result.out ? JSON.parse(result.out) : {};
  if (method === 'GET' && result.err.includes('HTTP 404')) return null;
  fail(`GitHub refused ${method} ${path}\n${result.err}`);
}

/** Every page of a list. */
function list(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const items = api('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`) ?? [];
    all.push(...items);
    if (items.length < 100) return all;
  }
}

/** True when everything in `want` is already in `have`. GitHub adds extra fields, which are ignored. */
function matches(want, have) {
  if (Array.isArray(want)) {
    return Array.isArray(have) && want.length === have.length && want.every((w) => have.some((h) => matches(w, h)));
  }
  if (want && typeof want === 'object') {
    return !!have && typeof have === 'object' && Object.entries(want).every(([k, v]) => matches(v, have[k]));
  }
  return want === have;
}

function change(what, action) {
  changes++;
  console.log(`${applying ? '  doing' : '  would'}  ${what}`);
  if (applying) action();
}

// 1. Sign-in
if (!run('gh', ['auth', 'status'], { allowFail: true }).ok) fail('GitHub did not accept the sign-in. INFRA_TOKEN may have expired: see README.md.');
const me = api('GET', 'user');
if (me.login.toLowerCase() !== config.owner.toLowerCase()) {
  fail(`gh is signed in as ${me.login}, but the owner in infra/github.json is ${config.owner}.`);
}
console.log(`${applying ? 'Applying' : 'Plan for'} ${slug}`);

// 2. Repository. Created by hand once, then managed from here.
const repo = api('GET', `repos/${slug}`);
if (!repo) fail(`${slug} doesn't exist, or the token can't see it.`);
if (repo.visibility !== config.visibility) {
  // Never flip this by script: going public exposes the whole history.
  fail(`the repo is ${repo.visibility} but the config says ${config.visibility}. Change it on GitHub yourself.`);
}
const settings = { description: config.description, ...config.settings };
if (!matches(settings, repo)) change('update repo settings', () => api('PATCH', `repos/${slug}`, settings));

// 3. Hosting: GitHub Pages serves the gh-pages branch, which the Game workflow fills.
const exists = (path) => api('GET', `repos/${slug}/${path}`);
if (!exists('git/ref/heads/gh-pages')) {
  change('create the gh-pages branch', () => {
    const blob = run('git', ['hash-object', '-w', '--stdin'], { input: '' }).out;
    const tree = run('git', ['mktree'], { input: `100644 blob ${blob}\t.nojekyll\n` }).out;
    const commit = run('git', [
      '-c', `user.name=${me.login}`, '-c', `user.email=${me.id}+${me.login}@users.noreply.github.com`,
      'commit-tree', tree, '-m', 'Start site',
    ]).out;
    // Git borrows gh's sign-in. The Game workflow may create the branch first, which is fine.
    const push = run('git', [
      '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
      'push', `https://github.com/${slug}.git`, `${commit}:refs/heads/gh-pages`,
    ], { allowFail: true });
    if (!push.ok && !exists('git/ref/heads/gh-pages')) fail(`could not create gh-pages\n${push.err}`);
  });
}
const source = { branch: 'gh-pages', path: '/' };
const pages = exists('pages');
if (!pages) change('turn on GitHub Pages', () => api('POST', `repos/${slug}/pages`, { source }));
else if (!matches({ build_type: 'legacy', source }, pages)) {
  change('point GitHub Pages at gh-pages', () => api('PUT', `repos/${slug}/pages`, { build_type: 'legacy', source }));
}

// 4. People
const joined = list(`repos/${slug}/collaborators`).map((c) => c.login.toLowerCase());
const invited = list(`repos/${slug}/invitations`).map((i) => i.invitee?.login?.toLowerCase());
for (const person of config.collaborators) {
  const login = person.toLowerCase();
  if (joined.includes(login)) continue;
  if (invited.includes(login)) console.log(`  waiting for ${person} to accept the invite`);
  else change(`invite ${person}`, () => api('PUT', `repos/${slug}/collaborators/${person}`, { permission: 'push' }));
}

// 5. Labels and starter issues. Issues are only ever added, never edited or reopened.
const labels = list(`repos/${slug}/labels`);
for (const label of config.labels) {
  const found = labels.find((l) => l.name.toLowerCase() === label.name.toLowerCase());
  if (!found) change(`add label ${label.name}`, () => api('POST', `repos/${slug}/labels`, label));
  else if (!matches(label, found)) {
    change(`update label ${label.name}`, () =>
      api('PATCH', `repos/${slug}/labels/${encodeURIComponent(found.name)}`, label));
  }
}
const titles = list(`repos/${slug}/issues?state=all`).map((i) => i.title);
for (const issue of config.issues) {
  if (!titles.includes(issue.title)) change(`open issue "${issue.title}"`, () => api('POST', `repos/${slug}/issues`, issue));
}

// 6. Merge rules for main: a pull request and a passing check. If approvalsNeeded is above 0,
// it only starts once someone else has joined, or nobody could merge.
const partnerJoined = config.collaborators.some((p) => joined.includes(p.toLowerCase()));
const ruleset = {
  name: 'Protect main',
  target: 'branch',
  enforcement: 'active',
  conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
  rules: [
    { type: 'deletion' },
    { type: 'non_fast_forward' },
    {
      type: 'pull_request',
      parameters: {
        required_approving_review_count: partnerJoined ? config.approvalsNeeded : 0,
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        // GitHub turns this on by default. Off, so Claude's pull requests can merge without a person.
        require_extra_approval_for_unattributed_changes: false,
        required_review_thread_resolution: false,
      },
    },
    {
      type: 'required_status_checks',
      parameters: {
        strict_required_status_checks_policy: false,
        required_status_checks: [{ context: 'check' }],
      },
    },
  ],
};
const current = list(`repos/${slug}/rulesets`).find((r) => r.name === ruleset.name);
if (!current) change('protect main', () => api('POST', `repos/${slug}/rulesets`, ruleset));
else if (!matches(ruleset, api('GET', `repos/${slug}/rulesets/${current.id}`))) {
  change('update the rules on main', () => api('PUT', `repos/${slug}/rulesets/${current.id}`, ruleset));
}

console.log(changes === 0 ? 'Nothing to change.' : applying ? `Done: ${changes} changes.` : `${changes} changes needed.`);
console.log(`Code  https://github.com/${slug}\nPlay  https://${config.owner.toLowerCase()}.github.io/${config.repo}/`);
if (config.collaborators.length === 0) console.log('Next  add your brother\'s GitHub username to "collaborators" in infra/github.json.');
else if (!partnerJoined && config.approvalsNeeded > 0) console.log('Next  approvals switch on within a day of the invite being accepted.');
