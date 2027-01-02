// Keepfall's server: one shared world, and the game's own page to play it from. It needs nothing but Node.
// `npm run server` builds and starts it. README.md in this folder says how to keep one running.
//
//   PORT    where it listens. 8787 if it isn't set
//   HOST    who can reach it. 127.0.0.1, this computer only, if it isn't set. 0.0.0.0 is everyone on the network
//   SEED    which land the world is. 1 if it isn't set
//   PAGES   other sites whose pages may connect, with commas between. Pages from this server always can
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { createHost } from '../src/core/online/host';
import { LONGEST } from '../src/core/online/messages';
import { seedFrom } from '../src/core/save';
import tuning from '../src/data/tuning.json';
import { accept } from './socket.mjs';

const KINDS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm' };
/** Connections at once, counting any that haven't said who they are yet. */
const MOST = 32;
/** How long someone has to say who they are, in milliseconds. */
const HELLO = 10_000;

/** Starts one. `game` is the folder with the built game. Resolves once it's listening. */
export async function start({ port = 8787, address = '127.0.0.1', seed = 1, pages = [], game = null, log = console.log } = {}) {
  const host = createHost(tuning, seed, log);
  const open = new Set();

  const server = createServer(async (request, response) => {
    const answer = (code, words) => { response.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end(words); };
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') { answer(405, 'No'); return; }
      const path = decodeURIComponent(new URL(request.url, 'http://here').pathname);
      if (path === '/status') { answer(200, `Keepfall is running. ${host.names.length} playing.`); return; }
      const file = game && join(game, normalize(path.endsWith('/') ? `${path}index.html` : path));
      // Nothing outside the game's own folder.
      if (!file || path.includes('\0') || !file.startsWith(game + sep) || !(await stat(file).catch(() => null))?.isFile()) { answer(404, 'Nothing here'); return; }
      response.writeHead(200, { 'content-type': KINDS[extname(file)] ?? 'application/octet-stream', 'cache-control': path.includes('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' });
      if (request.method === 'HEAD') { response.end(); return; }
      createReadStream(file).on('error', () => response.destroy()).pipe(response);
    } catch { answer(400, 'No'); }
  });

  server.on('upgrade', (request, socket, first) => {
    socket.on('error', () => {});
    // Any page in any browser can try to connect, so only the game's own may.
    const from = request.headers.origin;
    const own = from && URL.canParse(from) && new URL(from).host === request.headers.host;
    if ((from && !own && !pages.includes(from)) || open.size >= MOST) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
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
    async stop() {
      for (const line of open) line.close();
      host.stop();
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}

/** Starts one from the settings in the environment, until it's told to stop. */
export async function run(env, game) {
  const { port } = await start({ port: Number(env.PORT || 8787), address: env.HOST || '127.0.0.1', seed: seedFrom(env.SEED || '1'), pages: (env.PAGES ?? '').split(',').map((page) => page.trim()).filter(Boolean), game });
  console.log(`Keepfall is listening on port ${port}.`);
}
