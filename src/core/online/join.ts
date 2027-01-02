// Joining a shared world from the address of the page, for trying it out before there are join codes:
//   ?shared=here                    every tab of this browser that has it, with no server
//   ?shared=server                  the server this page came from
//   ?shared=ws://localhost:8787     a server somewhere else
// Add &name= to say who you are. With `here`, the first tab can add &seed= to choose the land.
import { newWorld } from '../save';
import type { Opened } from '../worlds';
import { addressOf, enter, inThisBrowser, type Line, overSocket } from './line';
import type { Welcome } from './messages';

export interface Joined { welcome: Welcome; line: Line }

const NOTE = "You're in a shared world, for testing. It isn't saved, and it goes once its server stops.";

/** Comes back with a world that can't be opened, and why, if it doesn't work out. Nothing is ever saved in this browser. */
export async function joinShared(shared: string, name: string, seed?: number): Promise<{ opened: Opened; joined: Joined | null }> {
  const fail = (why: string) => ({ opened: { save: newWorld(seed ?? 1), store: null, trouble: null, note: null, broken: why }, joined: null });
  const address = addressOf(shared, location);
  if (!address) return fail("That isn't the address of a shared world.");
  let line: Line;
  // A page on a secure address can't talk to a server on one that isn't.
  try { line = address === 'here' ? inThisBrowser() : overSocket(address); } catch { return fail("This browser won't connect to that address."); }
  const answer = await enter(line, name, seed);
  if ('no' in answer) { line.close(); return fail(answer.no); }
  const save = { ...newWorld(answer.seed), time: answer.time, chunks: new Map(Object.entries(answer.chunks)) };
  return { opened: { save, store: null, trouble: null, note: NOTE, broken: null }, joined: { welcome: answer, line } };
}
