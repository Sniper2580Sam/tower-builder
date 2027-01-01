---
name: ship-task
description: Have a second agent review and playtest finished work, then merge it. Use when an item is built, or when a brother says a task is done or asks to ship it.
---

1. Merge the latest `main` into the branch. If both sides changed the same thing, keep both intents, and ask if they can't both be kept.
2. Run `npm run check` and fix what fails.
3. **Start the `playtester` agent** with the item number and branch. Don't tell it what you think of the work. If that agent isn't available, start a general one and tell it to follow `.claude/agents/playtester.md`. Don't review your own work instead.
4. Fix what it finds, then have it check again until it says `PASS`. Its recording must show the final version, so have it record again if you changed anything you can see. After three rounds without a pass, stop and tell your brother what's wrong.
5. In TASKS.md, change the item's status to `Ready to play, <yyyy-mm-dd>`. Under Needs, add `- Try: ` with what to do in the game and what should happen. If there's nothing to see yet, start the line with `Nothing to see yet`. Add anything new that still needs doing.
6. If a game decision was made, write it into DESIGN.md and remove the question from "To decide" in TASKS.md.
7. Push, and open a pull request with the template filled in and the item number in the title. Summarise the second agent's review in it. Commit `public/built/<item>/` with the work, and show the pictures in the pull request with `https://raw.githubusercontent.com/Sniper2580Sam/tower-builder/<branch commit>/public/built/<item>/<picture>.jpg`.
8. Set it to merge itself, unless your brother asked to play it first:
   - In a cloud session: `gh api --method PUT repos/Sniper2580Sam/tower-builder/pulls/<number>/ccr/auto_merge -f merge_method=squash`. The usual `gh pr` commands don't work there, so open the pull request with `gh api` too.
   - On a computer: `gh pr merge <number> --auto --squash`.
   - If neither works, wait for `check` to pass, then `gh api --method PUT repos/Sniper2580Sam/tower-builder/pulls/<number>/merge -f merge_method=squash`.
9. If `check` fails, fix it on the same branch. Never weaken a test or a rule to get a merge through.
10. Once it's merged, send your brother the pictures and the clip in the chat so he can see it at a glance. If you can't send files, give him https://sniper2580sam.github.io/tower-builder/built/. Tell him what was built, what the second agent found and what it couldn't check. Give him the `Try` line and the live link from README.md, and ask how it plays.
