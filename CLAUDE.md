# Tower Builder

Samuel works only from his phone. Never ask him to run a command or edit a file: do it, or have a workflow do it.

Two brothers build this game, each with his own Claude. The Claudes can't see each other's chats, so anything the other one needs to know goes in this repo or its issues.

DESIGN.md says what the game is. Read it before changing gameplay. Blank sections are undecided: ask, don't invent.

## Commands

- `npm run dev`: play locally
- `npm run check`: types, tests and build. Must pass before a pull request.

## Areas

Stay in the area of the task. If it needs a change in an area the other brother owns, keep that change small and point it out in the pull request.

| Area | Folder | Owner |
|---|---|---|
| Core: loop, input, netcode | `src/core` | undecided |
| Players: movement, abilities | `src/players` | undecided |
| World: levels, hazards | `src/world`, `src/data/levels` | undecided |
| Art and sound | `src/render` | undecided |
| Infrastructure | `infra`, `scripts`, `.github` | undecided |

## Working rules

- One issue, one branch, one pull request. Keep pull requests small. Never push to `main`.
- Either Claude can merge its own pull request once `check` passes. Nobody has to approve it.
- If a merge breaks the game, revert it first, then fix it in a new pull request. Don't undo the other brother's work for any other reason without asking.
- `src/main.ts` only wires things together. Put logic in an area folder, so two branches rarely touch the same file.
- Numbers that change how the game feels go in `src/data/tuning.json`. Levels are JSON, one file each.
- Keep game rules in plain functions that don't touch the page, and test them in `tests/`.
- It must work with a keyboard and by touch.
- Ask before adding a package.
- This repo is public. Never commit keys, passwords or personal details.
- GitHub settings change in `infra/github.json`, never by hand on the website. Merging applies them through the Infrastructure workflow.
