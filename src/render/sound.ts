import type { Struck } from '../players/build';
import type { Ballista } from '../players/ballista';
import type { Blows, Fight, Weapon } from '../players/fight';
import type { Hammered } from '../players/hammer';
import type { Blast, Fuse } from '../players/tnt';
import type { Happenings } from '../world/falling';
import type { RaidStep } from '../world/raiders';
import { MATERIAL } from '../world/materials';
import { shareOf } from '../world/shapes';
import { BUBBLES, bubblesFor } from './breath';
import { DROPS, ticksAt } from './crossbow';
import { CLINK, type Ring, ringOf, RINGS, STRAW, strike, SWISH, THWACK } from './ring';

interface Ear { x: number; y: number; z: number; yaw: number }

/** Beyond this many blocks, nothing is heard. */
const EARSHOT = 70;

/** The highest pitch let through, usually and while the player is down. */
const CLEAR = 20000;
const DULL = 420;

/** Creaks, cracks and crashes, all made by the computer, so there are no sound files. */
export function createSound() {
  let audio: AudioContext | null = null;
  let out: AudioNode;
  let noise: AudioBuffer;
  let ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 };
  /** How many sounds are playing, so that a big collapse doesn't turn into mush. */
  let playing = 0;
  let fizz = 0;
  let drawing = false;
  let loaded = 1;

  /** Somewhere to send a sound, quieter with distance and to the correct side. Null if it's too far or too busy. */
  function place(x: number, y: number, z: number, loudness: number, most = 24): { to: AudioNode; now: number; audio: AudioContext } | null {
    if (!audio || audio.state !== 'running' || playing > most) return null;
    const [dx, dy, dz] = [x - ear.x, y - ear.y, z - ear.z];
    const far = Math.hypot(dx, dy, dz);
    if (far > EARSHOT) return null;
    const volume = audio.createGain();
    volume.gain.value = (loudness * (1 - far / EARSHOT)) / (1 + far * 0.08);
    const side = audio.createStereoPanner();
    side.pan.value = far < 1 ? 0 : ((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / far) * 0.8;
    volume.connect(side).connect(out);
    return { to: volume, now: audio.currentTime, audio };
  }

  let dull: BiquadFilterNode | null = null;
  let wasDown = false;
  let [bubblesLeft, lastShare, gasping] = [BUBBLES, 1, false];
  /** Seconds until the next heartbeat. */
  let beat = 0;

  function track(source: AudioScheduledSourceNode): void {
    playing++;
    source.onended = () => { playing--; };
  }

  /** A burst of filtered noise: thuds, cracks and rumbles. */
  function burst(x: number, y: number, z: number, loudness: number, pitch: number, length: number, delay = 0, sharp = 0.9, most = 24): void {
    const spot = place(x, y, z, loudness, most);
    if (!spot) return;
    const start = spot.now + delay;
    const source = spot.audio.createBufferSource();
    source.buffer = noise;
    const filter = spot.audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = sharp;
    filter.frequency.setValueAtTime(pitch, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, pitch * 0.25), start + length);
    const shape = spot.audio.createGain();
    shape.gain.setValueAtTime(0.0001, start);
    // A low filter lets through little of the noise, so low sounds need more push to be heard.
    shape.gain.exponentialRampToValueAtTime(Math.min(3, Math.max(1, Math.sqrt(1000 / pitch))), start + 0.008);
    shape.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(shape).connect(spot.to);
    source.start(start, Math.random() * 1.5, length + 0.05);
    track(source);
  }

  /** Something being struck: see ring.ts. It's never quite the same twice. */
  function hit(x: number, y: number, z: number, loudness: number, ring: Ring, high = 1, dead = 1, delay = 0): void {
    const spot = place(x, y, z, loudness);
    if (!spot) return;
    const sources = strike(spot.audio, spot.to, noise, spot.now + delay, ring, high * (0.94 + Math.random() * 0.12), dead);
    // However many parts it has, it's one sound.
    track(sources.at(-1)!);
  }

  /** Wood groaning under strain: a low note that wobbles as it slides. */
  function groan(x: number, y: number, z: number, loudness: number, length: number): void {
    const spot = place(x, y, z, loudness);
    if (!spot) return;
    const { now } = spot;
    const voice = spot.audio.createOscillator();
    voice.type = 'sawtooth';
    const low = 70 + Math.random() * 50;
    for (let i = 0; i <= 8; i++) voice.frequency.linearRampToValueAtTime(low * (1 + i * 0.07 + Math.random() * 0.25), now + (length * i) / 8);
    const filter = spot.audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480 + Math.random() * 300;
    filter.Q.value = 5;
    const shape = spot.audio.createGain();
    shape.gain.setValueAtTime(0.0001, now);
    shape.gain.linearRampToValueAtTime(0.9, now + length * 0.5);
    shape.gain.linearRampToValueAtTime(0.0001, now + length);
    voice.connect(filter).connect(shape).connect(spot.to);
    voice.start(now);
    voice.stop(now + length);
    track(voice);
  }

  /** A plucked string: a note that dies away quickly. */
  function pluck(loudness: number, pitch: number): void {
    const spot = place(ear.x, ear.y, ear.z, loudness);
    if (!spot) return;
    const { now } = spot;
    const string = spot.audio.createOscillator();
    string.type = 'triangle';
    string.frequency.setValueAtTime(pitch, now);
    string.frequency.exponentialRampToValueAtTime(pitch * 0.6, now + 0.16);
    const shape = spot.audio.createGain();
    shape.gain.setValueAtTime(0.9, now);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    string.connect(shape).connect(spot.to);
    string.start(now);
    string.stop(now + 0.2);
    track(string);
  }

  /** A soft note that fades away, right where the player is. */
  function note(pitch: number, loudness: number, length: number, delay: number, rise = 0.25): void {
    const spot = place(ear.x, ear.y, ear.z, loudness);
    if (!spot) return;
    const start = spot.now + delay;
    const voice = spot.audio.createOscillator();
    voice.frequency.value = pitch;
    const shape = spot.audio.createGain();
    shape.gain.setValueAtTime(0.0001, start);
    shape.gain.exponentialRampToValueAtTime(1, start + rise);
    shape.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.connect(shape).connect(spot.to);
    voice.start(start);
    voice.stop(start + length);
    track(voice);
  }

  /** A rough voice or a horn: a buzz that slides from one pitch to another. */
  function voice(x: number, y: number, z: number, loudness: number, from: number, to: number, length: number, delay = 0, bright = 5): void {
    const spot = place(x, y, z, loudness);
    if (!spot) return;
    const start = spot.now + delay;
    const buzz = spot.audio.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(from, start);
    buzz.frequency.exponentialRampToValueAtTime(to, start + length);
    const filter = spot.audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = from * bright;
    const shape = spot.audio.createGain();
    shape.gain.setValueAtTime(0.0001, start);
    shape.gain.exponentialRampToValueAtTime(0.8, start + Math.min(0.06, length * 0.3));
    shape.gain.setValueAtTime(0.8, start + length * 0.6);
    shape.gain.exponentialRampToValueAtTime(0.0001, start + length);
    buzz.connect(filter).connect(shape).connect(spot.to);
    buzz.start(start);
    buzz.stop(start + length);
    track(buzz);
  }

  /** Two sounds that go on and on: the hiss of rain and the moan of the wind. Made when a storm first comes. */
  let storm: Record<'rain' | 'wind', { volume: GainNode; filter: BiquadFilterNode }> | null = null;
  function steady(type: BiquadFilterType, sharp: number, speed: number): { volume: GainNode; filter: BiquadFilterNode } {
    const source = audio!.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = speed;
    const filter = audio!.createBiquadFilter();
    filter.type = type;
    filter.Q.value = sharp;
    const volume = audio!.createGain();
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(out);
    source.start();
    return { volume, filter };
  }

  const middle = (cells: readonly { x: number; y: number; z: number }[]) => {
    const sum = cells.reduce((a, c) => ({ x: a.x + c.x, y: a.y + c.y, z: a.z + c.z }), { x: 0, y: 0, z: 0 });
    return [sum.x / cells.length + 0.5, sum.y / cells.length + 0.5, sum.z / cells.length + 0.5] as const;
  };
  const weigh = (block: number) => MATERIAL[block]?.weight ?? 1;

  return {
    /** Browsers only allow sound after a click, so call this when the game starts. */
    wake(): void {
      if (!audio) {
        audio = new AudioContext();
        // Keeps a big collapse from distorting.
        const limit = audio.createDynamicsCompressor();
        limit.threshold.value = -14;
        limit.ratio.value = 8;
        const volume = audio.createGain();
        volume.gain.value = 2.4;
        // And a soft ceiling, because a blast gets through before the limiter reacts. Ordinary sounds are barely changed.
        const quieter = audio.createGain();
        quieter.gain.value = 0.25;
        const ceiling = audio.createWaveShaper();
        ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.9 * Math.tanh(((i - 1024) / 1024) * (4 / 0.9)));
        // Everything sounds far away while the player is down.
        dull = audio.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.value = CLEAR;
        volume.connect(dull).connect(limit).connect(quieter).connect(ceiling).connect(audio.destination);
        out = volume;
        noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      void audio.resume();
    },
    hear(from: Ear): void { ear = from; },
    /** Timber that's carrying too much. */
    creak({ x, y, z }: { x: number; y: number; z: number }): void { groan(x, y, z, 0.9, 0.9); },
    /** The Heartstone settling into the ground: a thud, then a deep bell that fades slowly. */
    heart({ x, y, z }: { x: number; y: number; z: number }): void {
      burst(x, y, z, 1.2, 300, 0.5);
      for (const [pitch, loudness, length] of [[98, 0.5, 4], [196, 0.3, 3.2], [294, 0.16, 2.6], [494, 0.08, 1.8]] as const) {
        const spot = place(x, y, z, loudness);
        if (!spot) return;
        const voice = spot.audio.createOscillator();
        voice.frequency.value = pitch;
        const shape = spot.audio.createGain();
        shape.gain.setValueAtTime(0.0001, spot.now);
        shape.gain.exponentialRampToValueAtTime(1, spot.now + 0.03);
        shape.gain.exponentialRampToValueAtTime(0.0001, spot.now + length);
        voice.connect(shape).connect(spot.to);
        voice.start(spot.now);
        voice.stop(spot.now + length);
        track(voice);
      }
    },
    /** Call every step. The world goes dull and a slow heartbeat takes over while the player is down, then it all opens up again. */
    down(dt: number, isDown: boolean): void {
      if (isDown !== wasDown) {
        wasDown = isDown;
        if (audio && dull) dull.frequency.setTargetAtTime(isDown ? DULL : CLEAR, audio.currentTime, isDown ? 0.25 : 0.7);
        if (isDown) burst(ear.x, ear.y, ear.z, 1.1, 170, 0.7);
        // Waking up: three soft notes, going up.
        else for (const [i, pitch] of [196, 294, 392].entries()) note(pitch, 0.16, 2.4, i * 0.22);
        beat = 1.2;
      }
      if (!isDown || (beat -= dt) > 0) return;
      beat = 1.25;
      burst(ear.x, ear.y, ear.z, 0.55, 95, 0.16);
      burst(ear.x, ear.y, ear.z, 0.4, 80, 0.18, 0.24);
    },
    /** Call every step, with how much air is left from 0 to 1. Each bubble pops, and coming up after a while is a gasp. */
    breathe(share: number): void {
      const bubbles = bubblesFor(share);
      if (bubbles < bubblesLeft) note(620 + Math.random() * 120, 0.1, 0.12, 0, 0.01);
      if (share > lastShare && lastShare < 0.5 && !gasping) burst(ear.x, ear.y, ear.z, 0.35, 2600, 0.45, 0, 0.7);
      gasping = share > lastShare;
      bubblesLeft = bubbles;
      lastShare = share;
    },
    /** A block the player has just hit. It sounds like what it's made of, and a little lower each time it's closer to breaking. */
    dig({ cell, block, done }: Struck): void {
      const [x, y, z] = [cell.x + 0.5, cell.y + 0.5, cell.z + 0.5];
      const name = ringOf(block);
      hit(x, y, z, 0.36 + done * 0.14, RINGS[name], 1.08 - done * 0.12);
      if (done < 1) return;
      // Breaking: glass comes down in pieces, and everything else gives way with a crunch.
      if (name === 'glass' || name === 'ice') for (let i = 0; i < 5; i++) hit(x, y, z, 0.34, RINGS[name], 0.9 + Math.random() * 0.9, 0.7, 0.03 + i * 0.045 + Math.random() * 0.02);
      else hit(x, y, z, 0.5, RINGS[name], 0.72, 0.8, 0.045);
    },
    /** A block the player has just put down: lower than hitting one, and it doesn't ring for as long, with a soft thump under it. Thin shapes are lighter and higher. Nothing sounds if the block was taken away. */
    build({ x, y, z }: { x: number; y: number; z: number }, block: number, form: number): void {
      if (!block) return;
      const size = 0.55 + 0.45 * shareOf(form);
      hit(x + 0.5, y + 0.5, z + 0.5, 0.75 * size, RINGS[ringOf(block)], 0.82 / Math.sqrt(size), 0.55);
      burst(x + 0.5, y + 0.5, z + 0.5, 0.2 * size, 190 / size, 0.09, 0, 1.2);
    },
    /** The hammer on something cracked: a clean knock, higher the more whole it is, and brighter when it's as good as new. */
    mend({ cell, block, left }: NonNullable<Hammered['mended']>): void {
      const [x, y, z] = [cell.x + 0.5, cell.y + 0.5, cell.z + 0.5];
      hit(x, y, z, 0.5, RINGS[ringOf(block)], 1.25 - left * 0.3, 0.8);
      if (!left) hit(x, y, z, 0.3, RINGS[ringOf(block)], 1.6, 1, 0.09);
    },
    /** A whole building going down: a few heavy knocks, one after another, and a deep thump under them. */
    readyMade({ x, y, z }: { x: number; y: number; z: number }): void {
      for (let i = 0; i < 5; i++) burst(x + Math.random() * 6 - 3, y + 1 + i, z + Math.random() * 6 - 3, 0.9, 1500 - i * 160, 0.09, i * 0.075, 2);
      burst(x, y, z, 1.6, 150, 0.5);
    },
    /** Raiders are coming: two long notes on a horn. */
    horn({ x, y, z }: { x: number; y: number; z: number }): void {
      voice(x, y + 20, z, 0.9, 98, 98, 0.9);
      voice(x, y + 20, z, 1, 131, 128, 1.8, 0.8);
    },
    /** The end of a raid: three notes going up if it was won, and two going down if it was lost. */
    raidOver({ x, y, z }: { x: number; y: number; z: number }, won: boolean): void {
      if (won) [196, 247, 294].forEach((note, i) => voice(x, y + 4, z, 0.8, note, note, i === 2 ? 1.6 : 0.5, i * 0.35));
      else [131, 87].forEach((note, i) => voice(x, y + 4, z, 0.9, note, note * 0.96, i ? 2 : 0.9, i * 0.8));
    },
    /** Call every step, with what the raiders did. They always grunt before they swing. */
    raid({ grunts, blows, beaten }: RaidStep): void {
      for (const { x, y, z } of grunts.slice(0, 4)) voice(x, y, z, 0.5, 105 + Math.random() * 45, 75, 0.24, 0, 7);
      for (const { x, y, z, on } of blows.slice(0, 4)) {
        if (on === 'heart') for (const pitch of [620, 930]) voice(x, y, z, 0.16, pitch, pitch * 0.97, 0.7, 0, 1.5);
        burst(x, y, z, 0.8, on === 'block' ? 1500 : 700, 0.12, 0, 2);
        burst(x, y, z, 0.7, 240, 0.2);
      }
      for (const { x, y, z } of beaten.slice(0, 3)) voice(x, y, z, 0.5, 140, 55, 0.5, 0, 6);
    },
    /**
     * Call every step. `rain` and `wind` are how loud each is, from 0 to 1, and `open` is how open the sky is above the
     * player: a storm is quieter and duller from indoors. `time` makes the wind rise and fall.
     */
    weather({ rain, wind, open }: { rain: number; wind: number; open: number }, time: number): void {
      if (!audio || audio.state !== 'running' || (!storm && rain + wind === 0)) return;
      storm ??= { rain: steady('bandpass', 0.4, 1), wind: steady('bandpass', 1.6, 0.7) };
      const now = audio.currentTime;
      const gust = 0.5 + 0.3 * Math.sin(time * 0.75) + 0.2 * Math.sin(time * 1.9);
      storm.rain.volume.gain.setTargetAtTime(rain * 0.085 * (0.3 + 0.7 * open), now, 0.3);
      storm.rain.filter.frequency.setTargetAtTime(700 + 2300 * open, now, 0.3);
      storm.wind.volume.gain.setTargetAtTime(wind * 0.3 * (0.35 + 0.65 * open) * (0.5 + gust), now, 0.3);
      storm.wind.filter.frequency.setTargetAtTime((220 + 260 * gust) * (0.6 + 0.4 * open), now, 0.3);
    },
    /** Thunder from this many blocks away: a long, low roll that swells and dies. */
    thunder(far: number, open: number): void {
      if (!audio || audio.state !== 'running') return;
      const now = audio.currentTime;
      const near = Math.max(0, 1 - far / 1100);
      const source = audio.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.playbackRate.value = 0.5;
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(90 + 190 * near * open, now);
      filter.frequency.exponentialRampToValueAtTime(60, now + 4);
      const shape = audio.createGain();
      const loud = (0.5 + 1.1 * near) * (0.5 + 0.5 * open);
      shape.gain.setValueAtTime(0.0001, now);
      // A few rolls, each quieter than the last.
      for (const [at, share] of [[0.15, 1], [0.7, 0.45], [1.1, 0.8], [1.9, 0.3], [2.3, 0.5]] as const) shape.gain.linearRampToValueAtTime(loud * share, now + at);
      shape.gain.exponentialRampToValueAtTime(0.0001, now + 4.5);
      source.connect(filter).connect(shape).connect(out);
      source.start(now, Math.random());
      source.stop(now + 4.6);
      track(source);
    },
    /** Call every step, with the lit fuses and whatever has just blown up. */
    blast(dt: number, fuses: readonly Fuse[], blasts: readonly Blast[]): void {
      for (const { at: { x, y, z } } of blasts.slice(0, 4)) {
        // Bangs may use a few extra places, so the last in a long chain is still heard.
        burst(x, y, z, 1.6, 3200, 0.3, 0, 0.9, 36);
        burst(x, y, z, 1.9, 240, 1.3, 0.01, 0.9, 36);
        burst(x, y, z, 0.9, 700, 1.8, 0.08);
      }
      fizz -= dt;
      const [first] = fuses;
      if (!first || fizz > 0) return;
      fizz = 0.07;
      const nearest = fuses.reduce((a, b) => (Math.hypot(b.x - ear.x, b.y - ear.y, b.z - ear.z) < Math.hypot(a.x - ear.x, a.y - ear.y, a.z - ear.z) ? b : a), first);
      burst(nearest.x, nearest.y, nearest.z, 0.2, 9000, 0.1);
    },
    /** Call every step, with how much the player was hurt and the weapon that's out. */
    fight({ swung, shot, hits, struck, smashed }: Blows, { drawn, loading }: Pick<Fight, 'drawn' | 'loading'>, hurt: number, weapon: Weapon | null): void {
      const heavy = weapon === 'axe' || weapon === 'maul';
      if (swung) hit(ear.x, ear.y, ear.z, heavy ? 0.42 : 0.34, SWISH, heavy ? 0.66 : 1);
      if (drawn > 0 && !drawing) groan(ear.x, ear.y, ear.z, 0.35, 0.5);
      drawing = drawn > 0;
      // A crossbow's crank ticks as it winds, and the bolt drops into its groove with a click.
      if (weapon === 'crossbow' && loading > loaded) {
        if (ticksAt(loading) > ticksAt(loaded)) burst(ear.x, ear.y, ear.z, 0.3, 2300 + ticksAt(loading) * 45, 0.03, 0, 5);
        if (loading >= DROPS && loaded < DROPS) for (const late of [0, 0.05]) burst(ear.x, ear.y, ear.z, 0.45, 1700 - late * 8000, 0.05, late, 4);
      }
      loaded = loading;
      if (shot && weapon === 'crossbow') {
        pluck(0.5, 120);
        burst(ear.x, ear.y, ear.z, 0.7, 480, 0.11, 0, 1.4);
        burst(ear.x, ear.y, ear.z, 0.5, 2600, 0.06, 0, 2);
      } else if (shot) {
        pluck(0.35 * shot, 190);
        burst(ear.x, ear.y, ear.z, 0.35 * shot, 3000, 0.12);
      }
      for (const { x, y, z, by, foe } of hits.slice(0, 4)) {
        hit(x, y, z, 0.26 + by * 0.012, THWACK, heavy ? 0.78 : 1);
        if (foe.wears === 'mail' || foe.wears === 'plate') hit(x, y, z, 0.4, CLINK);
        else if (foe.wears === 'padding') hit(x, y, z, 0.4, STRAW);
      }
      // A war hammer lands with a thud you can feel.
      const thud = smashed?.at ?? hits.find((one) => one.with === 'maul');
      if (thud) burst(thud.x, thud.y, thud.z, 1, 150, 0.28, 0, 1);
      for (const { x, y, z } of struck.slice(0, 4)) burst(x, y, z, 0.7, 1300, 0.08, 0, 3);
      if (hurt > 0) burst(ear.x, ear.y, ear.z, Math.min(1.1, 0.4 + hurt * 0.05), 330, 0.26);
    },
    /** Call every step, with the bolts that have just been shot and the ballistas that are now ready: a heavy twang with a thump, and a click. */
    ballistas({ shots, loaded }: { shots: readonly { x: number; y: number; z: number }[]; loaded: readonly Ballista[] }): void {
      for (const { x, y, z } of shots.slice(0, 4)) {
        voice(x, y, z, 0.7, 92, 70, 0.4, 0, 4);
        burst(x, y, z, 0.9, 420, 0.14, 0, 1.4);
        burst(x, y, z, 0.5, 1900, 0.07, 0.03, 2);
      }
      for (const { x, y, z } of loaded.slice(0, 4)) for (const late of [0, 0.07]) burst(x + 0.5, y + 1, z + 0.5, 0.4, 1500 - late * 5000, 0.045, late, 5);
    },
    play({ warned, fell, landed, broken }: Happenings): void {
      if (warned.length) {
        const [x, y, z] = middle(warned);
        const size = Math.min(1, 0.35 + Math.log10(warned.length) * 0.3);
        const light = warned.filter((b) => weigh(b.block) < 2).length;
        if (light) groan(x, y, z, size * 1.8, 0.6);
        // Stone ticks and cracks instead.
        if (light < warned.length) for (let i = 0; i < 4; i++) burst(x, y, z, size * 1.2, 2600 - i * 250, 0.05, i * 0.11 + Math.random() * 0.06, 3);
      }
      if (fell.length) {
        const [x, y, z] = middle(fell);
        const size = Math.min(1, 0.3 + Math.log10(fell.length) * 0.35);
        burst(x, y, z, size, 900, 0.25);
        if (fell.length > 12) burst(x, y, z, size * 1.5, 220, Math.min(2.2, 0.8 + fell.length / 200), 0, 0.9, 36);
      }
      if (landed.length) {
        const [x, y, z] = middle(landed);
        const heavy = landed.reduce((most, l) => Math.max(most, weigh(l.block)), 0);
        const hard = landed.reduce((total, l) => total + l.force, 0);
        const size = Math.min(1.2, 0.25 + Math.log10(1 + hard) * 0.35);
        burst(x, y, z, size, heavy < 2 ? 1100 : 520, 0.22 + size * 0.25);
        burst(x, y, z, size, 190, 0.3 + size * 0.3);
      }
      for (const { x, y, z, block } of broken.slice(0, 4)) {
        hit(x, y, z, 0.6, RINGS[ringOf(block)], 0.8);
        hit(x, y, z, 0.4, RINGS[ringOf(block)], 0.62, 0.8, 0.05);
      }
    },
  };
}
