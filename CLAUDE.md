# Tower Builder

Samuel works only from his phone. Never ask him to run a command or edit a file: do it, or have a workflow do it.

Two brothers build this game, each with his own Claude. The Claudes can't see each other's chats, so anything the other one needs to know goes in this repo.

DESIGN.md says what the game is. Read it before changing gameplay. Items marked *(proposed)* can be built but may change. Anything under "To decide" in TASKS.md is undecided: ask, don't invent.

TASKS.md is the only list of what's left to build. **Claiming is the first thing you do.** As soon as a brother wants an item, run `npm run task claim <item>`, before you ask him questions, plan, read further or write any code. Two Claudes have already nearly built the same item because one asked questions first. If it's in progress for someone else, leave it alone. If you claim one and then don't build it, release it.

Straight after claiming, ask your brother anything with his name on it under "Questions for the brothers" in TASKS.md, before you build. `npm run task claim` and `npm run task list` show them. That's also how to ask the other brother something.

This is enforced: you can't edit `src/` without a claim, and a pull request that changes the game fails its check if its author hasn't claimed anything. A playtest item is only done when the brothers say it passed.

**Nothing ships until a second agent has checked it.** After building an item, start the `playtester` agent. It reviews the code, plays the game, and records pictures and a clip. Fix what it finds, then merge. `/ship-task` has the steps.

## Commands

- `npm run dev`: play locally
- `npm run task list`: what's free, taken and done
- `npm run playtest`: plays the built game in a browser and takes pictures
- `npm run server`: builds the game and runs a shared world for it. `server/README.md` has more
- `npm run check`: types, tests and build. Must pass before a pull request.

## Areas

Stay in the area of the task. If it needs a change in an area the other brother owns, keep that change small and point it out in the pull request.

Take items from your own brother's areas. If nothing there is free, he can take a free item from the other brother's areas, but only after the two of them have agreed. Ask him whether they have. Claiming first still applies to every item.

| Area | Folder | Owner |
|---|---|---|
| Core: loop, input, netcode | `src/core`, `server` | Samuel |
| Players: movement, abilities | `src/players` | Ben |
| World: blocks, terrain, collapse | `src/world`, `src/data` | Samuel |
| Art and sound | `src/render` | Ben |
| Infrastructure | `infra`, `scripts`, `.github` | Samuel |
| Concepts | `concepts/<name>` | Whoever's item it is |

Each set of concepts has its own folder. If it has an `index.html`, it's published at `/concepts/<name>/` next to the game.

## Working rules

- One item, one branch, one pull request. Keep pull requests small. Never push to `main`.
- Either Claude can merge its own pull request once the `playtester` agent passes it and `check` is green. The brothers don't have to approve it first: they play it on the live game afterwards.
- If a merge breaks the game, revert it first, on a branch starting with `revert-` (it doesn't need a claim), then fix it in a new pull request. Don't undo the other brother's work for any other reason without asking.
- `src/main.ts` only wires things together. Put logic in an area folder, so two branches rarely touch the same file.
- Numbers that change how the game feels go in `src/data/tuning.json`. Materials, with their spans and weights, go in `src/data/materials.json`.
- Keep game rules in plain functions that don't touch the page or the graphics, so a server can run them later, and test them in `tests/`.
- The game is PC only, with keyboard and mouse. Don't add touch controls.
- In a shared world, the server decides what breaks, falls and blows up. Anything new that changes blocks for a player has to be added to `src/core/online` too, or it's undone there straight away. Until then, leave it out of shared worlds.
- Ask before adding a package.
- This repo is public. Never commit keys, passwords or personal details.
- GitHub settings change in `infra/github.json`, never by hand on the website. Merging applies them through the Infrastructure workflow.
