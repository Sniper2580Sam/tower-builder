// The front door of a shared world: who gets in, and keeping it running while anyone is there. Join codes and the
// owner's approval will go here. Node and the browser's own shared world both use it.
import type { Tuning } from '../../players/player';
import { LAND_VERSION, wildLand } from '../../world/land';
import { STEP } from '../loop';
import { type Hello, LONGEST, nameFrom, PROTOCOL, type Refusal, type Said, SEND_EVERY } from './messages';
import { createRoom, type Member, type Room } from './room';

/** One player's end of a connection. */
export interface Visitor {
  /** Call with everything they send. */
  heard(text: string): void;
  /** Call once they've gone. */
  gone(): void;
}

export interface Host {
  /** Someone has connected. `say` sends to them, and `close` hangs up. */
  visit(say: (text: string) => void, close: () => void): Visitor;
  readonly names: readonly string[];
  stop(): void;
}

const NEWER = 'This world is on a different version of the game. Reload the page, and if that changes nothing, its server needs an update.';
/** The most the world catches up at once if the computer is busy, in steps. After that it just runs late. */
const CATCH_UP = 30;

/** `seed` picks the land. Without one, the first player's choice does. `log` is told who comes and goes. */
export function createHost(t: Tuning, seed: number | null, log: (words: string) => void = () => {}): Host {
  let room: Room | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const open = (wanted: number) => { const land = wildLand(wanted); return createRoom({ land, seed: wanted }, t); };
  // Ready before anyone asks, because making the land takes a moment.
  if (seed !== null) room = open(seed);

  // Runs only while someone is there, and only as often as there's something to send, so that an empty world costs nothing.
  const pause = () => { if (timer !== null) clearInterval(timer); timer = null; };
  function run(): void {
    if (timer !== null) return;
    let last = performance.now();
    let owed = 0;
    timer = setInterval(() => {
      const now = performance.now();
      owed = Math.min(owed + (now - last) / 1000 / STEP, CATCH_UP);
      last = now;
      for (; owed >= 1; owed--) room!.step(STEP);
    }, STEP * SEND_EVERY * 1000);
  }

  return {
    get names() { return room?.names ?? []; },
    visit(say, close) {
      let member: Member | null = null;
      let over = false;
      const refuse = (no: string) => { over = true; say(JSON.stringify({ no } satisfies Refusal)); close(); };
      return {
        heard(text) {
          if (over) return;
          let said: unknown = null;
          try { if (text.length <= LONGEST) said = JSON.parse(text); } catch { /* Not one of ours. */ }
          if (!said || typeof said !== 'object') { this.gone(); close(); return; }
          if (member) {
            // One bad message must never bring the world down for everyone else.
            try { member.hear(said as Said); } catch (error) { log(`Dropped a player: ${String(error)}`); this.gone(); close(); }
            return;
          }
          const hello = said as Partial<Hello>;
          if (hello.hello !== PROTOCOL || hello.land !== LAND_VERSION) { refuse(NEWER); return; }
          room ??= open(Number.isSafeInteger(hello.seed) ? hello.seed! : 1);
          const name = nameFrom(hello.name, `Player ${room.names.length + 1}`);
          member = room.join(name, say);
          if (!member) { refuse('This world is full.'); return; }
          log(`${name} came in. ${room.names.length} playing.`);
          run();
        },
        gone() {
          if (over) return;
          over = true;
          if (!member) return;
          member.leave();
          log(`Someone left. ${room!.names.length} playing.`);
          if (!room!.names.length) pause();
        },
      };
    },
    stop: pause,
  };
}
