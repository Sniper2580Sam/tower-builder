// Plays the built game in a real browser, for the playtester agent.
//   npm run playtest          a quick run: start, walk, sprint, jump, pause
// For your own tests and recordings, import openGame from this file. .claude/agents/playtester.md shows how.
// It needs Playwright and ffmpeg, which Claude's cloud sessions have.
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
export const shots = join(root, 'playtest-shots');

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const places = [root, execSync('npm root -g', { encoding: 'utf8' }).trim()];
  try {
    return require(require.resolve('playwright', { paths: places }));
  } catch {
    throw new Error("Playwright isn't installed here. Run this in a Claude cloud session, or play the game by hand.");
  }
}

const FPS = 30;

/** Runs in the page. Time only moves when we say so, which makes smooth clips on a slow machine. */
function manualClock() {
  let now = 0;
  let next = 0;
  const waiting = new Map();
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => (waiting.set(++next, callback), next);
  window.cancelAnimationFrame = (id) => waiting.delete(id);
  window.advanceTime = (ms) => {
    now += ms;
    const due = [...waiting.values()];
    waiting.clear();
    for (const callback of due) callback(now);
  };
}

/**
 * Opens the built game (run `npm run build` first) and clicks to start.
 * state() gives the player's position and speed, hold(keys, ms) holds keys down, look(x, y) moves the mouse
 * in pixels, shot(name) saves a picture, and errors collects anything the page complained about.
 *
 * start begins in another biome: heartlands, highlands, coast, frostlands, badlands or forest.
 * seed picks the world, and it isn't saved. Use seed: null to play the way a brother does, with a random world that is.
 *
 * With item set to a TASKS.md number, pictures go to public/built/<item>/, and everything after start() is
 * recorded there as clip.mp4. Aim for 8 to 15 seconds. Each second takes about five to record.
 */
export async function openGame({ item, start = '', seed = 1, width = item ? 960 : 1280, height = item ? 540 : 720 } = {}) {
  const folder = item ? join(root, 'public/built', item) : shots;
  const frames = item && mkdtempSync(join(tmpdir(), 'frames-'));
  let frame = 0;
  let recording = false;
  const server = await preview({ root, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  const browser = await loadPlaywright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (item) await page.addInitScript(manualClock);
  const open = (from) => page.goto(`${server.resolvedUrls.local[0]}?${new URLSearchParams({ ...(seed !== null && { seed }), ...(from && { start: from }) })}`);
  await open(start);
  mkdirSync(folder, { recursive: true });

  /** Lets time pass. When recording, that means drawing and saving each frame. */
  const pass = async (ms, eachFrame = async () => {}) => {
    if (!item) return page.waitForTimeout(ms);
    const count = Math.max(1, Math.round((ms / 1000) * FPS));
    for (let i = 0; i < count; i++) {
      await eachFrame(count);
      await page.evaluate((step) => window.advanceTime(step), 1000 / FPS);
      if (!recording) continue;
      await page.screenshot({ path: join(frames, `${String(frame++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
  };
  if (item) await pass(100);

  let mouse = { x: width / 2, y: height / 2 };
  const game = {
    page, errors,
    wait: (ms) => pass(ms),
    state: () => page.evaluate(() => window.towerBuilder.state()),
    async start() {
      // Turning can leave the mouse outside the window.
      // The top of the screen is clear of the menu's buttons.
      mouse = { x: width / 2, y: 10 };
      await page.waitForFunction(() => window.towerBuilder, null, { timeout: 15000, polling: 100 });
      await page.mouse.click(mouse.x, mouse.y);
      await page.waitForFunction(() => window.towerBuilder?.state().playing, null, { timeout: 15000, polling: 100 });
      await pass(100);
      recording = !!item;
    },
    /** Begins again in another biome, such as 'badlands'. The recording carries on from there. */
    async goTo(from) {
      recording = false;
      await open(from);
      if (item) await pass(100);
      await this.start();
    },
    async hold(keys, ms) {
      for (const key of [keys].flat()) await page.keyboard.down(key);
      await pass(ms);
      for (const key of [keys].flat()) await page.keyboard.up(key);
    },
    /** When recording, the turn is spread over ms. */
    async look(x, y, ms = 600) {
      if (item) {
        // The game ignores mouse jumps of over 400 pixels, so big turns take longer.
        const slowest = Math.ceil(Math.max(Math.abs(x), Math.abs(y)) / 300) * (1000 / FPS);
        return pass(Math.max(ms, slowest), async (count) => {
          mouse = { x: mouse.x + x / count, y: mouse.y + y / count };
          await page.mouse.move(mouse.x, mouse.y);
        });
      }
      // In small moves, like a hand would.
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x), Math.abs(y)) / 50));
      for (let i = 0; i < steps; i++) {
        mouse = { x: mouse.x + x / steps, y: mouse.y + y / steps };
        await page.mouse.move(mouse.x, mouse.y);
      }
      await page.waitForTimeout(50);
    },
    shot: (name) => page.screenshot(item
      ? { path: join(folder, `${name}.jpg`), type: 'jpeg', quality: 82 }
      : { path: join(folder, `${name}.png`) }),
    async close() {
      await browser.close();
      await new Promise((done) => server.httpServer.close(done));
      if (!item) return;
      if (frame) {
        // H.264, so the clip plays on phones.
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, '%05d.jpg'),
          '-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(folder, 'clip.mp4')]);
      }
      rmSync(frames, { recursive: true, force: true });
    },
  };
  return game;
}

async function quickRun() {
  const game = await openGame();
  const results = [];
  const check = (what, ok, detail = '') => results.push({ what, ok, detail });
  const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  try {
    await game.shot('1-menu');
    await game.start();
    await game.wait(300);
    await game.shot('2-start');

    const a = await game.state();
    await game.hold('KeyW', 1000);
    const b = await game.state();
    check('W walks forward', moved(a, b) > 2, `${moved(a, b).toFixed(1)} blocks`);

    await game.hold('KeyS', 1000);
    await game.wait(300);
    const c = await game.state();
    await game.hold(['ShiftLeft', 'KeyW'], 1000);
    const d = await game.state();
    check('Shift goes faster', moved(c, d) > moved(a, b) * 1.2, `${moved(c, d).toFixed(1)} blocks`);

    await game.look(-300, 0);
    check('Mouse turns the view', (await game.state()).yaw > d.yaw + 0.3);
    await game.shot('3-turned');

    await game.wait(300);
    const ground = (await game.state()).y;
    await game.page.keyboard.down('Space');
    let top = 0;
    for (let i = 0; i < 20; i++) top = Math.max(top, (await game.state()).y - ground);
    await game.page.keyboard.up('Space');
    check('Space jumps', top > 0.5, `seen at ${top.toFixed(2)} blocks`);

    await game.page.evaluate(() => document.exitPointerLock());
    await game.wait(700);
    const e = await game.state();
    await game.hold('KeyW', 400);
    check('Pausing stops the player', !e.playing && moved(e, await game.state()) === 0);
    await game.shot('4-paused');
    check('No errors on the page', game.errors.length === 0, game.errors.join(' | '));
  } finally {
    await game.close();
  }
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.what}${r.detail ? `: ${r.detail}` : ''}`);
  console.log(`Pictures are in ${shots}. Look at them.`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await quickRun();
