---
name: ship-task
description: Check finished work, open a pull request and merge it. Use when a brother says a task is done or asks to ship it.
---

1. Merge the latest `main` into the branch. If both sides changed the same thing, keep both intents, and ask if they can't both be kept.
2. Run `npm run check` and fix what fails.
3. If a game decision was made, add it to the Decisions table in DESIGN.md.
4. Push, and open a pull request with the template filled in and `Closes #<issue>` in the body.
5. Set it to merge itself, unless your brother asked to play it first:
   - In a cloud session: `gh api --method PUT repos/Sniper2580Sam/tower-builder/pulls/<number>/ccr/auto_merge -f merge_method=squash`. The usual `gh pr` commands don't work there, so open the pull request with `gh api` too.
   - On a computer: `gh pr merge <number> --auto --squash`.
   - If neither works, wait for `check` to pass, then `gh api --method PUT repos/Sniper2580Sam/tower-builder/pulls/<number>/merge -f merge_method=squash`.
6. If `check` fails, fix it on the same branch. Never weaken a test or a rule to get a merge through.
7. Once it's merged, say what changed and give the live link from README.md.
