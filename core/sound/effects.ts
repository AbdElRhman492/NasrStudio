import { join } from 'node:path';
import { HOME } from '../files';
import { RATE, peakOf, readPcm, samples, type Pcm, type Stereo } from './pcm';
import { room, steadyNoise } from './room';

/**
 * Every effect is made here from one recorded mouse click (CC0), and the rest by arithmetic.
 * Source and licence are in `core/sound/SOURCES.md`. Each sound starts on its first sample, so it lands exactly where it should.
 * All notes are in C, like the background, so nothing clashes.
 */
export type SoundKind = 'click' | 'typing' | 'transition' | 'success' | 'highlight' | 'focus' | 'chapter';
export type SoundBank = Record<SoundKind, Stereo[]>;

const SOURCE = join(HOME, 'core/sound/source/mouse-click.wav');
/** Where the press and the release are inside the recording. */
const PRESS = { fromMs: 119, ms: 55 };
const RELEASE = { fromMs: 214, ms: 60 };
/** The release comes a little sooner than in the original, so the click is heard as one. */
const RELEASE_AT_MS = 78;
const KEYS = 7;
const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.5, G6: 1567.98 } as const;

const make = (ms: number, at: (seconds: number, i: number) => number): Pcm => Float32Array.from({ length: samples(ms) }, (_, i) => at(i / RATE, i));

/** Soft at both ends, so the cut itself does not tick. */
const soften = (pcm: Pcm, inMs: number, outMs: number): Pcm => {
  const [a, b] = [Math.max(1, samples(inMs)), Math.max(1, samples(outMs))];
  return pcm.map((v, i) => v * Math.min(1, i / a) * Math.min(1, (pcm.length - 1 - i) / b));
};
const toPeakOne = (pcm: Pcm): Pcm => {
  const peak = peakOf(pcm);
  return peak === 0 ? pcm : pcm.map((v) => v / peak);
};
const lowPass = (pcm: Pcm, hz: number): Pcm => {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let y = 0;
  return pcm.map((v) => (y += k * (v - y)));
};
const highPass = (pcm: Pcm, hz: number): Pcm => {
  const low = lowPass(pcm, hz);
  return pcm.map((v, i) => v - low[i]!);
};
const cut = (pcm: Pcm, fromMs: number, ms: number): Pcm => pcm.slice(samples(fromMs), samples(fromMs) + samples(ms));
const speedUp = (pcm: Pcm, ratio: number): Pcm =>
  Float32Array.from({ length: Math.floor((pcm.length - 1) / ratio) }, (_, i) => {
    const at = i * ratio;
    const n = Math.floor(at);
    return pcm[n]! + (pcm[n + 1]! - pcm[n]!) * (at - n);
  });

const click = (source: Pcm): Pcm => {
  const press = soften(cut(source, PRESS.fromMs, PRESS.ms), 0.2, 25);
  const release = soften(cut(source, RELEASE.fromMs, RELEASE.ms), 0.2, 30);
  const out = new Float32Array(samples(RELEASE_AT_MS) + release.length);
  out.set(press);
  release.forEach((v, i) => { out[samples(RELEASE_AT_MS) + i]! += v * 0.7; });
  return toPeakOne(lowPass(out, 9000));
};

/** A keyboard key from the same mouse recording, so the two belong together. Each key differs slightly from the last. */
const key = (source: Pcm, n: number): Pcm => {
  const base = cut(source, n % 2 === 0 ? PRESS.fromMs : RELEASE.fromMs, 45);
  return toPeakOne(lowPass(highPass(soften(speedUp(base, 0.8 + n * 0.055), 0.3, 28), 180), 3800 + n * 280));
};

/** A quiet breath of air that swells and goes. `peak` is where it is loudest, from 0 to 1. */
const air = (ms: number, peak: number, topHz: number, seed: number): Pcm => {
  const noise = steadyNoise(seed);
  const seconds = ms / 1000;
  const bend = Math.log(0.5) / Math.log(peak);
  let slow = 0;
  let fast = 0;
  const raw = make(ms, (t) => {
    const swell = Math.sin(Math.PI * (t / seconds) ** bend) ** 2;
    const hz = 260 + topHz * swell;
    const n = noise();
    fast += (1 - Math.exp((-2 * Math.PI * hz * 1.8) / RATE)) * (n - fast);
    slow += (1 - Math.exp((-2 * Math.PI * hz * 0.45) / RATE)) * (n - slow);
    return (fast - slow) * swell;
  });
  // Without these two filters it is a sharp hiss instead of air.
  return toPeakOne(soften(lowPass(lowPass(raw, 3000), 3000), 2, 40));
};

/** A wooden note: the fundamental and two overtones that die quickly, like a marimba. */
const mallet = (hz: number, decay: number) => (t: number): number =>
  t < 0 ? 0 : Math.min(1, t / 0.003) * (Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay) + 0.22 * Math.sin(2 * Math.PI * hz * 3.93 * t) * Math.exp(-t / (decay * 0.22)) + 0.06 * Math.sin(2 * Math.PI * hz * 9.2 * t) * Math.exp(-t / (decay * 0.08)));
/** The rim of a glass: it rises gently and lasts, with no strike. */
const glass = (hz: number, decay: number) => (t: number): number =>
  t < 0 ? 0 : Math.min(1, t / 0.03) * Math.exp(-t / decay) * (Math.sin(2 * Math.PI * hz * t) + 0.18 * Math.sin(2 * Math.PI * hz * 2.004 * t));

/** Three rising notes (G, C, E): done. */
const success = (): Pcm => {
  const [low, high, top] = [mallet(NOTE.G5, 0.18), mallet(NOTE.C6, 0.3), glass(NOTE.E6, 0.36)];
  return toPeakOne(soften(make(1100, (t) => 0.8 * low(t) + high(t - 0.11) + 0.22 * top(t - 0.22)), 0.5, 160));
};
/** The frame closing on its target: one small touch of glass. */
const highlight = (): Pcm => {
  const [touch, ring] = [mallet(NOTE.E6, 0.06), glass(NOTE.G6, 0.12)];
  return toPeakOne(soften(make(360, (t) => touch(t) + 0.25 * ring(t - 0.02)), 0.5, 80));
};
/** The frame closing around the logo in the intro: three notes together, like a chord. */
const focus = (): Pcm => {
  const notes = [glass(NOTE.C5, 0.55), glass(NOTE.G5, 0.5), glass(NOTE.E6, 0.4)];
  const touch = mallet(NOTE.C6, 0.16);
  return toPeakOne(soften(make(1500, (t) => notes.reduce((sum, n, i) => sum + n(t - i * 0.035) * (0.8 - i * 0.25), 0) + 0.35 * touch(t)), 0.5, 300));
};
/** A new chapter: two quiet steps up. */
const chapter = (): Pcm => {
  const [a, b] = [mallet(NOTE.E5, 0.16), mallet(NOTE.G5, 0.26)];
  return toPeakOne(soften(make(800, (t) => 0.75 * a(t) + b(t - 0.13)), 0.5, 160));
};

/** How long after its start the transition sound is loudest. */
export const TRANSITION_PEAK_MS = 330;

export const soundBank = async (): Promise<SoundBank> => {
  const source = await readPcm(SOURCE);
  return {
    click: [room(click(source), 0.05, 1)],
    typing: Array.from({ length: KEYS }, (_, n) => room(key(source, n), 0.04, 2 + n)),
    // The loudest moment of the air is the fastest moment of the movement.
    transition: [room(air(900, TRANSITION_PEAK_MS / 900, 1500, 7), 0.12, 20)],
    success: [room(success(), 0.3, 21)],
    highlight: [room(highlight(), 0.28, 22)],
    focus: [room(focus(), 0.34, 23)],
    chapter: [room(chapter(), 0.3, 24)],
  };
};
