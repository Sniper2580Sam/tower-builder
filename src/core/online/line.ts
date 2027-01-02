// How a page reaches a shared world: over the internet or a home network, or inside the same browser for testing.
import { helloFrom, type Refusal, type Welcome } from './messages';

export interface Line {
  say(text: string): void;
  /** Just the next thing that arrives. Fails, with words for the player, if the other end goes away first. */
  next(): Promise<string>;
  /** Hands over everything that arrives, starting with anything that already has. `ended` is called once, with words for the player, if the other end goes away. */
  hear(text: (text: string) => void, ended: (why: string) => void): void;
  close(): void;
}

const GONE = 'The shared world has gone. Reload the page to go back in.';

/** Keeps whatever arrives until someone is listening. */
function createLine(say: (text: string) => void, close: () => void): { line: Line; arrived(text: string): void; ended(why?: string): void } {
  const early: string[] = [];
  let listener: Parameters<Line['hear']> | null = null;
  let once: { done(text: string): void; fail(why: Error): void } | null = null;
  let end: string | null = null;
  return {
    line: {
      say, close,
      next: () => new Promise((done, fail) => {
        if (early.length) done(early.shift()!);
        else if (end) fail(new Error(end));
        else once = { done, fail };
      }),
      hear(text, ended) {
        listener = [text, ended];
        early.splice(0).forEach(text);
        if (end) ended(end);
      },
    },
    arrived(text) {
      if (once) { once.done(text); once = null; } else if (listener) listener[0](text); else early.push(text);
    },
    ended(why = GONE) {
      if (end) return;
      end = why;
      once?.fail(new Error(why));
      listener?.[1](why);
    },
  };
}

export function overSocket(address: string): Line {
  const socket = new WebSocket(address);
  const unsent: string[] = [];
  const { line, arrived, ended } = createLine((text) => { if (socket.readyState === WebSocket.CONNECTING) unsent.push(text); else if (socket.readyState === WebSocket.OPEN) socket.send(text); }, () => socket.close());
  let opened = false;
  socket.onopen = () => { opened = true; unsent.splice(0).forEach((text) => socket.send(text)); };
  socket.onmessage = ({ data }) => { if (typeof data === 'string') arrived(data); };
  socket.onclose = () => ended(opened ? undefined : "The server for this shared world isn't answering. Is it running?");
  return line;
}

/** A world shared by the tabs of one browser, with no server. It's only for trying things out. */
export function inThisBrowser(): Line {
  const { port } = new SharedWorker(new URL('./here.worker.ts', import.meta.url), { type: 'module' });
  const { line, arrived, ended } = createLine((text) => port.postMessage(text), () => { port.postMessage(null); ended(); });
  port.onmessage = ({ data }: MessageEvent<string>) => arrived(data);
  addEventListener('pagehide', () => line.close());
  return line;
}

/**
 * Works out where `?shared=` points. `here` is this browser, and `server` is whatever this page came from. Anything else
 * has to be the address of a server. Null if it isn't any of those.
 */
export function addressOf(shared: string, page: { protocol: string; host: string }): 'here' | string | null {
  if (shared === 'here') return 'here';
  if (shared === 'server') return `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}/`;
  try { return /^wss?:$/.test(new URL(shared).protocol) ? new URL(shared).href : null; } catch { return null; }
}

/** Asks to come in. Gives the world, or why not, in words for the player. */
export async function enter(line: Line, name: string, seed?: number): Promise<Welcome | Refusal> {
  line.say(JSON.stringify(helloFrom(name, seed)));
  try { return JSON.parse(await line.next()) as Welcome | Refusal; } catch (error) { return { no: error instanceof Error ? error.message : GONE }; }
}
