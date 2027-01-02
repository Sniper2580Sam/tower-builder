import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { outOfDate, start } from '../server/start.mjs';
import { createGuest } from '../src/core/online/guest';
import { enter, overSocket } from '../src/core/online/line';
import { helloFrom, LONGEST } from '../src/core/online/messages';
import { restoreInto } from '../src/core/saver';
import { newWorld } from '../src/core/save';
import tuning from '../src/data/tuning.json';
import { createPlayer } from '../src/players/player';
import { BLOCK } from '../src/world/blocks';
import { wildLand } from '../src/world/land';
import { World } from '../src/world/world';

// The real server, on this computer only, with real connections to it.
let server;
let address;
const folder = mkdtempSync(join(tmpdir(), 'keepfall-'));
const game = join(folder, 'dist');
beforeAll(async () => {
  mkdirSync(join(game, 'assets'), { recursive: true });
  writeFileSync(join(game, 'index.html'), '<title>Keepfall</title>');
  writeFileSync(join(folder, 'secret.txt'), 'secret');
  mkdirSync(join(game, '.git'));
  writeFileSync(join(game, '.git', 'config'), 'secret');
  writeFileSync(join(game, 'version.txt'), `${'b'.repeat(40)}\n`);
  server = await start({ port: 0, game, pages: ['https://example.com'], log: () => {} });
  address = `127.0.0.1:${server.port}`;
});
afterAll(async () => { await server.stop(); rmSync(folder, { recursive: true, force: true }); });

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, most = 8000) {
  for (let spent = 0; spent < most; spent += 20) { if (what()) return; await wait(20); }
  throw new Error('It never happened');
}

async function play(name) {
  const line = overSocket(`ws://${address}/`);
  const welcome = await enter(line, name);
  const land = wildLand(welcome.seed);
  const world = new World(land);
  restoreInto(world, { ...newWorld(welcome.seed), chunks: new Map(Object.entries(welcome.chunks)) });
  const guest = createGuest(welcome, line, world, tuning);
  const player = createPlayer(land.start());
  const timer = setInterval(() => { guest.step(1 / 60); guest.collapses.step(1 / 60); guest.tnt.step(1 / 60); guest.tell(player, { yaw: 0, pitch: 0 }, false); }, 1000 / 60);
  return { world, guest, player, leave() { clearInterval(timer); line.close(); } };
}

describe('the server', () => {
  it('lets two players share the real world', async () => {
    const [sam, ben] = [await play('Sam'), await play('Ben')];
    await until(() => sam.guest.friends.length === 1 && ben.guest.friends.length === 1);
    const at = { x: Math.floor(sam.player.x) + 2, y: Math.floor(sam.player.y), z: Math.floor(sam.player.z) };
    while (sam.world.isSolid(at.x, at.y, at.z)) at.y++;
    for (let up = 0; up < 3; up++) {
      sam.world.set(at.x, at.y + up, at.z, BLOCK.wood);
      sam.guest.did({ built: { ...at, y: at.y + up }, struck: null, took: null, put: null });
    }
    await until(() => ben.world.get(at.x, at.y + 2, at.z) === BLOCK.wood);
    ben.world.set(at.x, at.y, at.z, BLOCK.air);
    ben.guest.did({ built: null, struck: null, took: { cell: at, block: BLOCK.wood, form: 0, done: 1, at }, put: null });
    for (const one of [sam, ben]) await until(() => one.world.get(at.x, at.y + 2, at.z) === BLOCK.air);
    sam.player.x += 1;
    await until(() => Math.abs(ben.guest.friends[0].x - sam.player.x) < 0.01);
    ben.leave();
    await until(() => sam.guest.friends.length === 0);
    sam.leave();
    await until(() => sam.guest.lost !== null);
  });

  const get = (path, method = 'GET') => new Promise((done, fail) => request({ host: '127.0.0.1', port: server.port, path, method }, (answer) => { let text = ''; answer.on('data', (some) => { text += some; }).on('end', () => done({ code: answer.statusCode, text })); }).on('error', fail).end());
  it("hands out the game, and nothing outside the game's folder", async () => {
    expect((await get('/')).text).toContain('Keepfall');
    expect((await get('/?shared=server')).text).toContain('Keepfall');
    expect((await get('/status')).text).toContain('0 playing');
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/assets/../../secret.txt', '/.git/config', '/assets/..%2f.git/config', '/%2egit/config', '/assets', '/%00', '/%']) {
      const { code, text } = await get(path);
      expect([400, 404], path).toContain(code);
      expect(text).not.toContain('secret');
    }
    expect((await get('/', 'POST')).code).toBe(405);
  });

  /** Sends raw bytes after connecting properly, and says how it ended. */
  const raw = (bytes, headers = '') => new Promise((done) => {
    const socket = connect(server.port, '127.0.0.1');
    let got = Buffer.alloc(0);
    let sent = false;
    socket.on('data', (some) => {
      got = Buffer.concat([got, some]);
      if (!sent && got.includes('\r\n\r\n')) { sent = true; if (got.includes(' 101 ')) for (const some of [bytes].flat()) socket.write(some); got = got.subarray(got.indexOf('\r\n\r\n') + 4); }
    });
    socket.on('close', () => done(got));
    socket.write(`GET / HTTP/1.1\r\nHost: ${address}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${headers}\r\n`);
  });
  const frame = (kind, text, { last = true, mask = true } = {}) => {
    const body = Buffer.from(text);
    const head = body.length > 125 ? [126, body.length >> 8, body.length & 255] : [body.length];
    head[0] |= mask ? 128 : 0;
    return Buffer.concat([Buffer.from([(last ? 128 : 0) | kind, ...head]), ...(mask ? [Buffer.from([1, 2, 3, 4])] : []), mask ? body.map((byte, i) => byte ^ [1, 2, 3, 4][i & 3]) : body]);
  };
  const code = (got) => got.readUInt16BE(got.length - 2);
  it('hangs up on anything that breaks the rules', async () => {
    expect(code(await raw(frame(1, 'hi', { mask: false })))).toBe(1002);
    expect(code(await raw(frame(0, 'hi')))).toBe(1002);
    expect(code(await raw(frame(2, 'hi')))).toBe(1003);
    expect(code(await raw(frame(9, 'x'.repeat(126))))).toBe(1002);
    expect(code(await raw(Buffer.from([129, 255, 0, 0, 0, 255, 0, 0, 0, 0])))).toBe(1009);
    expect(code(await raw(frame(1, 'not one of ours')))).toBe(1000);
    expect(code(await raw(frame(1, `"${'x'.repeat(LONGEST)}"`)))).toBe(1000);
    expect(code(await raw(frame(8, '')))).toBe(1000);
  });
  it("isn't slowed down by endless pings or empty pieces", async () => {
    const empty = Buffer.concat(Array.from({ length: 5000 }, () => frame(0, '', { last: false })));
    expect(code(await raw([frame(1, 'x', { last: false }), empty]))).toBe(1009);
    // Asks for answers and never reads them.
    const socket = connect(server.port, '127.0.0.1');
    socket.on('error', () => {});
    socket.write(`GET / HTTP/1.1\r\nHost: ${address}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`);
    const pings = Buffer.concat(Array.from({ length: 2000 }, () => frame(9, 'x'.repeat(125))));
    const sending = setInterval(() => { for (let i = 0; i < 20; i++) socket.write(pings); }, 10);
    await until(() => socket.destroyed);
    clearInterval(sending);
  });
  it('stops even if someone never hangs up', async () => {
    const other = await start({ port: 0, log: () => {} });
    for (const origin of ['https://elsewhere.com', `http://127.0.0.1:${other.port}`]) {
      const socket = connect({ port: other.port, host: '127.0.0.1', allowHalfOpen: true });
      socket.on('error', () => {});
      await new Promise((done) => { socket.once('readable', done); socket.write(`GET / HTTP/1.1\r\nHost: 127.0.0.1:${other.port}\r\nOrigin: ${origin}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`); });
    }
    const before = performance.now();
    await other.stop();
    expect(performance.now() - before).toBeLessThan(3000);
  });
  it('reads messages that arrive in pieces, and answers pings', async () => {
    const hello = JSON.stringify(helloFrom('Sam'));
    const whole = Buffer.concat([frame(1, hello.slice(0, 10), { last: false }), frame(9, 'yo'), frame(0, hello.slice(10)), frame(8, '')]);
    const got = await raw([...whole].map((byte) => Buffer.from([byte])));
    expect(got.subarray(0, 4)).toEqual(Buffer.from([0x8a, 2, ...Buffer.from('yo')]));
    expect(got.toString()).toContain('"welcome"');
  });
  it('only answers pages it knows', async () => {
    const open = (headers) => raw(frame(8, ''), headers);
    expect((await open('Origin: https://elsewhere.com\r\n')).length).toBe(0);
    expect((await open('Origin: null\r\n')).length).toBe(0);
    expect(code(await open('Origin: https://example.com\r\n'))).toBe(1000);
    expect(code(await open(`Origin: http://${address}\r\n`))).toBe(1000);
  });
  it("stops for a newer build, but not while anyone is playing or if it can't tell", async () => {
    let playing = 1;
    let stopped = null;
    const latest = `http://${address}/version.txt`;
    void outOfDate('a'.repeat(40), latest, () => playing, 20).then((build) => { stopped = build; });
    let same = false;
    void outOfDate('b'.repeat(40), latest, () => 0, 20).then(() => { same = true; });
    void outOfDate('a'.repeat(40), `http://${address}/`, () => 0, 20).then(() => { same = true; });
    await wait(200);
    expect(stopped).toBeNull();
    playing = 0;
    await until(() => stopped !== null);
    expect(stopped).toBe('b'.repeat(40));
    expect(same).toBe(false);
  });
  it('survives everything above', async () => {
    expect((await get('/status')).text).toContain('0 playing');
  });
});
