# The server

One shared world, and the game's own page to play it from. It's one file, and needs nothing but Node 22. Each merge to `main` builds it again, and publishes it beside the game as `server/server.mjs`.

It holds the world in memory for now, so **the world goes when the server stops**. Saving it, join codes and approving players come next: see "Stage 3" in [TASKS.md](../TASKS.md). Until then, keep it off the internet.

With nobody in it, it uses no processor at all. Eight players building, blowing things up and running about take about a tenth of one processor core and 120 MB of memory.

## Trying it

- **In one browser, with no server:** open the game with `?shared=here&name=Ben` in two windows side by side. A window that's covered up stands still.
- **On your own computer:** `npm run server`, then open http://localhost:8787/?shared=server in two windows.

## Keeping one running on Windows 11

These are steps for a Claude Code session on that computer. It's assumed to do other jobs that matter more, so:

- Look first. List what's running and which ports are in use. If 8787 is taken, pick another and use it throughout.
- Change nothing that's already there: no other program, service, task, setting or firewall rule.
- Never restart the computer.
- Ask before installing Node or Git, if either is missing, and before anything that needs an administrator.
- Keep the computer's name and address out of this repo. It's public.

Everything goes in one folder, called `Keepfall` here.

**1. Fetch the built game.** From inside `Keepfall`, leaving out the previews and recordings, which are large. Use PowerShell or cmd, not Git Bash, which changes `/*` into a folder of its own and leaves everything out without saying so. Afterwards, `game\index.html` and `game\server\server.mjs` should both be there.

```
git clone --depth 1 --single-branch --branch gh-pages --filter=blob:none --no-checkout https://github.com/Sniper2580Sam/tower-builder.git game
git -C game sparse-checkout set --no-cone "/*" "!/pr/" "!/built/"
git -C game checkout gh-pages
```

**2. Write `Keepfall\keep.cmd`.** It fetches the newest build, runs it, and starts again whenever it stops. The server stops by itself when there's a newer build and nobody is playing. Use the full paths to `git.exe` and `node.exe`, because the account it runs as might not find them. Save it with Windows line endings, or `goto` can miss its label.

```
@echo off
cd /d "%~dp0"
set HOST=0.0.0.0
set PORT=8787
set LATEST=https://sniper2580sam.github.io/tower-builder/server/version.txt
set GIT_TERMINAL_PROMPT=0
:again
del /q game\.git\*.lock 2> nul
"C:\Program Files\Git\cmd\git.exe" -c safe.directory=* -C game fetch --quiet --depth 1 origin gh-pages && "C:\Program Files\Git\cmd\git.exe" -c safe.directory=* -C game reset --quiet --hard FETCH_HEAD
"C:\Program Files\nodejs\node.exe" --max-old-space-size=512 game\server\server.mjs > server.log 2>&1
move /y server.log server-before.log > nul
ping -n 31 127.0.0.1 > nul
goto again
```

**3. Try it.** Put `HOST=127.0.0.1` in `keep.cmd` for now, so Windows doesn't ask about its firewall: a wrong answer there affects everything else that uses Node. Run it by hand, and check that http://localhost:8787/status says it's running and that http://localhost:8787/?shared=server opens the world. Then stop it, and check that nothing is listening on the port any more, because closing the window can leave `node` running.

**4. Have it start by itself.** Make one scheduled task called `Keepfall`, in Task Scheduler:

- It runs `keep.cmd` when the computer starts, and doesn't wait for anyone to sign in.
- It runs as `LOCAL SERVICE`, which can do very little. This matters: it runs whatever is merged to `main`. Give that account Modify on the `Keepfall` folder and nothing else.
- Priority 8, which is below normal, so anything else comes first.
- No time limit, and only one at a time.

Start the task by hand instead of restarting, and check `/status` again.

**5. Let the home network in, and nobody else.** In this order, so Windows never has to ask. Add one inbound firewall rule called `Keepfall`: TCP, this port only, the Private profile only, and only from the local subnet. Then put `HOST=0.0.0.0` back in `keep.cmd`, and end and start the task. Don't touch the router. Then open `http://<the computer's name>:8787/?shared=server` from another computer in the house.

If something goes wrong, `server-before.log` has what the last one said before it stopped.

**To take it away:** end the task, check that nothing is listening on the port, then delete the task, the firewall rule and the folder.

## Before it goes on the internet

The game's page is on a secure address, and browsers won't let it talk to a server that isn't on one too. So friends outside the house need the server to have a secure address of its own, either through a tunnel or with a domain and a certificate. Samuel decides that, after join codes (so strangers can't walk in) and saving (so nothing is lost). Then put the game's site in `PAGES`, so its page is allowed to connect.
