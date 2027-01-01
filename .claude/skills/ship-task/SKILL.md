---
name: ship-task
description: Check finished work and open a pull request. Use when a brother says a task is done or asks to ship it.
---

1. Merge the latest `main` into the branch. If both sides changed the same thing, keep both intents, and ask if they can't both be kept.
2. Run `npm run check` and fix what fails.
3. If a game decision was made, add it to the Decisions table in DESIGN.md.
4. Push, and open a pull request with the template filled in and `Closes #<issue>` in the body.
5. Tell them the play link will be posted on the pull request. Don't merge: the other brother plays it first.
