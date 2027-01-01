---
name: start-task
description: Claim an item in TASKS.md and start work on it. Use when a brother asks to start, pick up, claim or build something, or asks what to do next.
---

1. Run `npm run task list`. It reads the latest `main`.
2. Find the item they mean. If they didn't name one, offer the FREE ones and recommend one in an area nobody is working in.
3. If what they want isn't in TASKS.md, add it there with the same layout in a small pull request first, then claim it.
4. Run `npm run task claim <item>`. It takes about a minute. If it says "Not yours", stop, say who has it and offer another. Never build without a claim.
5. Start your work branch from the latest `origin/main`, named `<item>-<short-name>` unless the session gave you a branch.
6. Read the parts of DESIGN.md that the item covers, then say in two or three sentences what you'll change.

If you stop before finishing, push what you have and say so. If nobody will carry on, run `npm run task release <item>`.
