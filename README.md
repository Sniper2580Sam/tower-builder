# Tower Builder

Play the latest version on a PC: https://sniper2580sam.github.io/tower-builder/

See what's been built, on any device: https://sniper2580sam.github.io/tower-builder/built/

## Setup (repo owner, once, works on a phone)

1. Install the [Claude GitHub App](https://github.com/apps/claude) on this repo.
2. Make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for this repo only, with read and write access to Administration, Contents, Issues and Pages.
3. Save it as an Actions secret called `INFRA_TOKEN` under Settings > Secrets and variables > Actions. Don't paste it anywhere else.
4. Run the Infrastructure workflow from the Actions tab.

When the token expires, that workflow fails. Make a new one and replace the secret. Anyone with write access to this repo could use the token through a workflow, so only add people you trust.

## Adding a brother

1. Ask Claude to add his GitHub username to `collaborators` in `infra/github.json`, then merge the pull request.
2. He accepts the emailed invite, then connects GitHub at [claude.ai/code](https://claude.ai/code) and picks this repo.

## Working on it

[TASKS.md](TASKS.md) lists what's left to build and who is building what. Tell Claude `/start-task` to claim an item and `/ship-task` when it's ready. A second agent reviews and playtests the work before it merges, and records pictures and a clip of it. `/playtest` shows what's ready for you to play. Each pull request gets its own play link. It merges by itself once the tests pass, and that updates the live game.

Neither brother has to approve. To change that, set `approvalsNeeded` to 1 in `infra/github.json`, and change the merge rule in `CLAUDE.md` and the `ship-task` skill.

Each brother owns certain areas, listed in `CLAUDE.md`. Each Claude claims an item before doing anything else with it. Changes to the game are blocked without a claim.

## Where things are defined

| What | File |
|---|---|
| What's left to build, and who has it | `TASKS.md`, `scripts/tasks.mjs`, `scripts/claim-guard.mjs` |
| Repo, people, labels, merge rules | `infra/github.json`, `infra/apply.mjs`, `.github/workflows/infra.yml` |
| Tests, hosting, play links | `.github/workflows/game.yml`, `scripts/publish.sh` |
| Playing together | `src/core/online/`, `server/` |
| How both Claudes behave | `CLAUDE.md`, `.claude/` |
| The game itself | `DESIGN.md`, `src/` |

Taking a label out of `infra/github.json` doesn't remove it from GitHub. Do that by hand.
