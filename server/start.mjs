// Keepfall's server: one shared world, and the game's own page to play it from. It needs nothing but Node.
// `npm run server` builds and starts it. README.md in this folder says how to keep one running.
//
//   PORT    where it listens. 8787 if it isn't set
//   HOST    who can reach it. 127.0.0.1, this computer only, if it isn't set. 0.0.0.0 is everyone on the network
//   SEED    which land the world is. 1 if it isn't set
//   PAGES   other sites whose pages may connect, with commas between. Pages from this server always can
//   LATEST  where the newest build says which one it is. The server stops once there's a newer one and nobody is playing,
//           so that whatever keeps it running can fetch it and start again. It never looks if this isn't set
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream';
import { extname, join, normalize, sep } from 'node:path';
import { createHost } from '../src/core/online/host';
import { LONGEST } from '../src/core/online/messages';
import { seedFrom } from '../src/core/save';
import tuning from '../src/data/tuning.json';
import { accept, hangUp } from './socket.mjs';

const KINDS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm' };
/** Connections at once, counting any that haven't said who they are yet. */
const MOST = 32;
/** How long someone has to say who they are, in milliseconds. */
const HELLO = 10_000;

/** Starts one. `game` is the folder with the built game. Resolves once it's listening. */
export async function start({ port = 8787, address = '127.0.0.1', seed = 1, pages = [], game = null, log = console.log } = {}) {
  const host = createHost(tuning, seed, log);
  const open = new Set();
  /** Every connection, whatever it's for. */
  const sockets = new Set();

  const server = createServer(async (request, response) => {
    const answer = (code, words) => { response.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end(words); };
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') { answer(405, 'No'); return; }
      const path = decodeURIComponent(new URL(request.url, 'http://here').pathname);
      if (path === '/status') { answer(200, `Keepfall is running. ${host.names.length} playing.`); return; }
      const file = game && join(game, normalize(path.endsWith('/') ? `${path}index.html` : path));
      // Nothing outside the game's own folder, and nothing hidden in it, such as .git. Windows has short names with a ~ for those too.
      if (!file || /\0|~|[\\/]\./.test(path) || !file.startsWith(game + sep) || !(await stat(file).catch(() => null))?.isFile()) { answer(404, 'Nothing here'); return; }
      response.writeHead(200, { 'content-type': KINDS[extname(file)] ?? 'application/octet-stream', 'cache-control': path.includes('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' });
      if (request.method === 'HEAD') { response.end(); return; }
      // Lets go of the file even if they leave before it's all sent.
      pipeline(createReadStream(file), response, () => {});
    } catch { answer(400, 'No'); }
  });

  server.on('connection', (socket) => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  server.on('upgrade', (request, socket, first) => {
    socket.on('error', () => {});
    // Any page in any browser can try to connect, so only the game's own may.
    const from = request.headers.origin;
    const own = from && URL.canParse(from) && new URL(from).host === request.headers.host;
    if ((from && !own && !pages.includes(from)) || open.size >= MOST) { hangUp(socket, 'HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    let visitor = null;
    const line = accept(request, socket, first, { longest: LONGEST, onText: (text) => { clearTimeout(shy); visitor?.heard(text); }, onEnd: () => { clearTimeout(shy); open.delete(line); visitor?.gone(); } });
    const shy = setTimeout(() => line?.close(), HELLO);
    if (!line) { clearTimeout(shy); return; }
    open.add(line);
    visitor = host.visit(line.send, line.close);
  });

  await new Promise((done, fail) => { server.once('error', fail); server.listen(port, address, done); });
  return {
    port: server.address().port,
    names: () => host.names,
    async stop() {
      for (const line of open) line.close();
      host.stop();
      const closed = new Promise((done) => server.close(done));
      // Long enough to say goodbye, and no longer, or one lost laptop would keep this from ever stopping.
      await Promise.race([closed, new Promise((done) => setTimeout(done, 500))]);
      for (const socket of sockets) socket.destroy();
      await closed;
    },
  };
}

/** How often to look for a newer build, in milliseconds. */
const LOOK = 10 * 60_000;
/** Resolves once `latest` says something other than `build`, and nobody is playing. If it can't be reached, it just looks again later. */
export async function outOfDate(build, latest, playing, every = LOOK) {
  for (;;) {
    await new Promise((done) => setTimeout(done, every));
    try {
      const answer = await fetch(latest, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      const newest = answer.ok ? (await answer.text()).trim() : '';
      // A page that isn't what it should be is no reason to stop.
      if (/^[0-9a-f]{7,40}$/.test(newest) && newest !== build && playing() === 0) return newest;
    } catch { /* Offline, perhaps. */ }
  }
}

/** Starts one from the settings in the environment, until it's told to stop. */
export async function run(env, game, build) {
  const { port, names, stop } = await start({ port: Number(env.PORT || 8787), address: env.HOST || '127.0.0.1', seed: seedFrom(env.SEED || '1'), pages: (env.PAGES ?? '').split(',').map((page) => page.trim()).filter(Boolean), game });
  console.log(`Keepfall is listening on port ${port}. Build ${build}.`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void stop().then(() => process.exit(0)));
  if (!env.LATEST) return;
  console.log(`Stopping for build ${await outOfDate(build, env.LATEST, () => names().length)}.`);
  await stop();
  process.exit(0);
}
