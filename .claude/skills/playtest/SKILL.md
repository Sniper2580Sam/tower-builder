---
name: playtest
description: Show a brother what's ready to play and record what he thought. Use when he asks what to play, test or review, or says how an item went.
---

**If he's asking what to play:**

1. Run `npm run task list` and find the items marked "Ready to play".
2. For each one, give him its `Try` line from TASKS.md on `origin/main`, and the live link from README.md. If he's on his phone, give him https://sniper2580sam.github.io/tower-builder/built/ for pictures and clips. To play, he needs a PC with a keyboard and mouse, and should refresh the page first.
3. Ask two things: did it work, and did it feel good?

**If he's telling you how it went:**

- **It's good:** run `npm run task done <item>`.
- **Something's wrong:** ask enough to repeat the problem. Add a new item to TASKS.md, such as "Fix: player sticks to walls", at the end of the same step in a small pull request. Then offer to claim it. If the item itself is fine apart from that, mark it done.
- **It works but isn't fun:** write down what felt wrong in the new item, in his words. Don't argue for the current version.

A playtest item, such as 1.7, is only done when both brothers say it passed. Ask whether the other one has played it too.
