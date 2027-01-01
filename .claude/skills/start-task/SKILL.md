---
name: start-task
description: Claim an item in TASKS.md and start work on it. Use as soon as a brother asks to start, pick up, claim or build something, or asks what to do next, before asking him anything else.
---

**Claim first. Everything else comes after.** The other brother's Claude could be claiming the same item right now.

Who owns which area is in the Areas table in CLAUDE.md, and `npm run task list` shows each item's area.

1. **Claim it straight away.**
   - If he named an item, run `npm run task claim <item>` as your first action. "Can we do 1.2?" counts as naming it. The exception is an item in the other brother's areas: first ask whether they've agreed to it, unless he's already said so.
   - If he said something like "build the next bit", run `npm run task list`, and claim the first FREE item in his own areas.
   - Only if he asked to choose, show him the FREE items in his own areas first and recommend one. Claim it the moment he answers.
   - If nothing in his own areas is free, say so and show what's FREE in the other brother's. Claim one only once he says they've agreed.
   - If what he wants isn't in TASKS.md, add it there with the same layout in a small pull request, then claim it.
2. If it says "Not yours", stop. Say who has it and offer another. Don't draft anything for it.
3. Tell him it's claimed. Now read the parts of DESIGN.md that the item covers, and ask him any questions you have. Include everything with his name on it under "Questions for the brothers" in TASKS.md.
4. Start your work branch from the latest `origin/main`, named `<item>-<short-name>` unless the session gave you a branch.
5. Say in two or three sentences what you'll change, then build it.

If his answers mean you won't build it after all, run `npm run task release <item>` straight away. If you stop partway, push what you have and say so, and release it if nobody will carry on.
