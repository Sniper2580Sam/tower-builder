// The server's end of a WebSocket: just enough of RFC 6455 for short text messages, so the server needs nothing but Node.
// Browsers do the other end themselves.
import { createHash } from 'node:crypto';

const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const [MORE, TEXT, CLOSE, PING, PONG] = [0, 1, 8, 9, 10];
/** How often to check that someone is still there, in milliseconds. */
const CHECK = 20_000;
/** Someone this many bytes behind isn't keeping up, and would fill the computer's memory. */
const BEHIND = 8_000_000;
/** The most pieces one message can come in. Browsers hardly ever use more than one. */
const PIECES = 64;
/** How long someone gets to hang up at their end, in milliseconds. Some never do. */
const PATIENCE = 2000;

/** Says one last thing and hangs up, whether or not the other end does. */
export function hangUp(socket, last) {
  socket.end(last);
  setTimeout(() => socket.destroy(), PATIENCE).unref();
}

/** One message, or part of one, ready to send. Servers never scramble theirs. */
export function frame(kind, body = Buffer.alloc(0)) {
  const long = body.length > 65_535 ? 8 : body.length > 125 ? 2 : 0;
  const head = Buffer.alloc(2 + long);
  head[0] = 0x80 | kind;
  head[1] = long === 8 ? 127 : long === 2 ? 126 : body.length;
  if (long === 2) head.writeUInt16BE(body.length, 2);
  if (long === 8) head.writeBigUInt64BE(BigInt(body.length), 2);
  return Buffer.concat([head, body]);
}

/**
 * Takes over a connection from Node's `upgrade` event. Returns null, and hangs up, if it isn't a WebSocket. `longest` is
 * the most letters a message can have. Anything that breaks the rules ends the connection.
 */
export function accept(request, socket, first, { longest, onText, onEnd }) {
  const key = request.headers['sec-websocket-key'];
  if (request.method !== 'GET' || !/^websocket$/i.test(request.headers.upgrade ?? '') || request.headers['sec-websocket-version'] !== '13' || !/^[A-Za-z0-9+/]{22}==$/.test(key ?? '')) {
    hangUp(socket, 'HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + MAGIC).digest('base64')}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(0);

  let over = false;
  let heard = true;
  /** What has arrived and hasn't been read yet, and the parts so far of a message sent in several. */
  let waiting = Buffer.alloc(0);
  let parts = null;
  let size = 0;

  const end = (code) => {
    if (over) return;
    over = true;
    clearInterval(timer);
    if (code && socket.writable) {
      const body = Buffer.alloc(2);
      body.writeUInt16BE(code);
      hangUp(socket, frame(CLOSE, body));
    } else socket.destroy();
    onEnd();
  };
  /** Everything goes out through here, so nobody can make the server hold on to more than this. */
  const write = (bytes) => {
    if (over) return;
    if (socket.writableLength > BEHIND) { end(); return; }
    socket.write(bytes);
  };
  const timer = setInterval(() => {
    if (!heard) { end(); return; }
    heard = false;
    write(frame(PING));
  }, CHECK);
  timer.unref();

  /** Reads one frame off the front of what's waiting. Returns false if it hasn't all arrived. */
  function read() {
    if (waiting.length < 2) return false;
    const [last, kind, scrambled] = [(waiting[0] & 0x80) > 0, waiting[0] & 15, (waiting[1] & 0x80) > 0];
    let [length, at] = [waiting[1] & 127, 2];
    // Browsers always scramble theirs, and nobody has agreed any extensions.
    if (!scrambled || waiting[0] & 0x70 || (kind >= CLOSE && (!last || length > 125))) { end(1002); return false; }
    if (length === 126) { if (waiting.length < 4) return false; length = waiting.readUInt16BE(2); at = 4; }
    else if (length === 127) { if (waiting.length < 10) return false; length = Number(waiting.readBigUInt64BE(2)); at = 10; }
    // A letter takes up to four bytes.
    if (length + size > longest * 4) { end(1009); return false; }
    if (waiting.length < at + 4 + length) return false;
    const mask = waiting.subarray(at, at + 4);
    const body = Buffer.from(waiting.subarray(at + 4, at + 4 + length));
    for (let i = 0; i < length; i++) body[i] ^= mask[i & 3];
    waiting = waiting.subarray(at + 4 + length);

    if (kind === CLOSE) end(1000);
    else if (kind === PING) write(frame(PONG, body));
    else if (kind === TEXT || kind === MORE) {
      if ((kind === TEXT) === (parts !== null)) { end(1002); return false; }
      (parts ??= []).push(body);
      size += length;
      if (parts.length > PIECES) { end(1009); return false; }
      if (last) { const text = Buffer.concat(parts).toString('utf8'); [parts, size] = [null, 0]; onText(text); }
    } else if (kind !== PONG) end(1003);
    return !over;
  }
  const take = (data) => {
    if (over) return;
    heard = true;
    waiting = waiting.length ? Buffer.concat([waiting, data]) : data;
    while (read());
  };
  socket.on('data', take);
  socket.on('error', () => end());
  socket.on('close', () => end());
  socket.on('end', () => end());
  // After this returns, so whoever is listening is ready.
  if (first.length) queueMicrotask(() => take(first));

  return {
    send: (text) => write(frame(TEXT, Buffer.from(text))),
    close: () => end(1000),
  };
}
