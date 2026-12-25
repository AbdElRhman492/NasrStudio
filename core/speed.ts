import { existsSync, readFileSync } from 'node:fs';
import { arch, cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import type { ChromiumOptions, FfmpegOverrideFn } from '@remotion/renderer';
import { VERSION } from 'remotion/version';
import { CACHE, emptyDir, remove, writeJson } from './files';

/** How a film is drawn on this computer: what draws the pictures, what writes them into a film, and how many tabs draw at the same time. */
export type Way = { card: boolean; cardWrites: boolean; tabs: number };
/** Draws the film, or only these frames of it, into a file. */
export type Draw = (way: Way, out: string, frames?: [number, number], onTenth?: (tenth: number) => void) => Promise<void>;
export type Limits = { tabs: number; mostTabs: number; card: boolean; cardWrites: boolean };

/** Something else on the computer can make one try a little slower. A smaller difference than this says nothing. */
const CLEARLY_FASTER = 0.95;
const TABS = 8;
/** Each tab decodes a recording in 4K. */
const GB_PER_TAB = 4;

/** Three seconds of film: long enough to tell two ways of drawing apart, and short enough to try several of them. */
const SAMPLE_FRAMES = 90;
const WARM_UP_FRAMES = 10;
/** A card draws letters and shadows a little differently, and nobody can see that. Black or torn pictures go far below this. */
const SAME_PICTURE = 0.98;

const SAVED = join(CACHE, 'speed.json');

const askedTabs = (): number | undefined => {
  const asked = Number(process.env.STUDIO_RENDER_TABS);
  return Number.isInteger(asked) && asked > 0 ? asked : undefined;
};
const cardAllowed = (): boolean => process.env.STUDIO_GRAPHICS_CARD !== 'off';

export const mostTabs = (cores: number, memoryGb: number): number =>
  Math.max(1, Math.min(TABS, Math.floor(cores / 2), Math.round(memoryGb / GB_PER_TAB)));

/** What may be tried here. The number of tabs in `.env` is an order, not a start. */
export const limitsHere = (): Limits => {
  const most = askedTabs() ?? mostTabs(cpus().length, totalmem() / 2 ** 30);
  return {
    tabs: askedTabs() ?? Math.min(most, Math.max(1, Math.min(3, Math.floor(cpus().length / 4)))), mostTabs: most, card: cardAllowed(),
    // On a Mac the card writes at the speed of the processor, and the picture gets worse.
    cardWrites: cardAllowed() && process.platform !== 'darwin',
  };
};

/**
 * Tries one change at a time and keeps what is clearly faster. No list of computers says which way that is: a strong card beside a weak
 * processor and the opposite are both common. `time` answers in seconds, or `null` for a way that does not work here.
 */
export const fastestWay = async (o: Limits & { time: (way: Way) => Promise<number | null> }): Promise<Way> => {
  let best: Way = { card: false, cardWrites: false, tabs: o.tabs };
  if (!o.card && !o.cardWrites && o.tabs >= o.mostTabs) return best;
  const first = await o.time(best);
  if (first === null) throw new Error('The film could not be drawn on this computer');
  let seconds = first;
  const keepIfFaster = async (change: Partial<Way>): Promise<boolean> => {
    const way = { ...best, ...change };
    const took = await o.time(way);
    if (took === null || took > seconds * CLEARLY_FASTER) return false;
    [best, seconds] = [way, took];
    return true;
  };
  if (o.card) await keepIfFaster({ card: true });
  if (o.cardWrites) await keepIfFaster({ cardWrites: true });
  while (best.tabs < o.mostTabs && (await keepIfFaster({ tabs: best.tabs + 1 })));
  return best;
};

/** Another computer, another version of the renderer or another order in `.env` asks for a new measurement. */
const thisComputer = (): string =>
  [process.platform, arch(), cpus()[0]?.model.trim(), cpus().length, `${Math.round(totalmem() / 2 ** 30)}GB`, VERSION, JSON.stringify(limitsHere())].join(', ');

export const savedWay = (): Way | undefined => {
  if (!existsSync(SAVED)) return undefined;
  try {
    const { computer, way } = JSON.parse(readFileSync(SAVED, 'utf8')) as { computer: string; way: Way };
    return computer === thisComputer() ? way : undefined;
  } catch {
    return undefined;
  }
};
export const saveWay = (way: Way): void => writeJson(SAVED, { computer: thisComputer(), way });

export const describeWay = (way: Way): string =>
  `${way.card ? 'the graphics card' : 'the processor'} draws, ${way.cardWrites ? 'the graphics card' : 'the processor'} writes the film, ${way.tabs} at a time`;

type Film = { draw: Draw; frames: number; likeness: (a: string, b: string) => Promise<number> };

/** Draws the middle of this film in different ways, and remembers the fastest one that gives the same picture. */
const measureWays = async ({ draw, frames, likeness }: Film): Promise<Way> => {
  const dir = join(CACHE, 'speed');
  emptyDir(dir);
  const limits = limitsHere();
  const from = Math.max(0, Math.floor((frames - SAMPLE_FRAMES) / 2));
  const last = Math.min(frames, from + SAMPLE_FRAMES) - 1;
  // The very first pictures wait for the disk and the browser. Without this, the first way would look slow and every other one fast.
  await draw({ card: false, cardWrites: false, tabs: limits.tabs }, join(dir, 'warm-up.mp4'), [from, Math.min(last, from + WARM_UP_FRAMES - 1)]);
  let first: string | undefined;
  let tries = 0;
  const time = async (way: Way): Promise<number | null> => {
    const file = join(dir, `${(tries += 1)}.mp4`);
    const started = performance.now();
    try {
      await draw(way, file, [from, last]);
    } catch (err) {
      if (!first) throw err;
      return null;
    }
    const seconds = (performance.now() - started) / 1000;
    if (first && (await likeness(first, file)) < SAME_PICTURE) return null;
    first ??= file;
    return seconds;
  };
  const way = await fastestWay({ ...limits, time });
  remove(dir);
  saveWay(way);
  return way;
};

/** Draws a whole film the fastest way this computer has. The first film on a computer finds out which way that is. */
export const drawFilm = async (o: Film & { out: string; onTenth: (tenth: number) => void }): Promise<void> => {
  let way = savedWay();
  if (!way) {
    console.log('The first film on this computer. Finding the fastest way to draw it...');
    way = await measureWays(o);
    console.log(`Fastest here: ${describeWay(way)}`);
  }
  try {
    await o.draw(way, o.out, undefined, o.onTenth);
  } catch (err) {
    if (!way.card && !way.cardWrites) throw err;
    // A card can run out of memory in a long film, or its driver can stop. The film matters more than the speed.
    console.log('The graphics card stopped. Drawing the film again without it...');
    const safe: Way = { card: false, cardWrites: false, tabs: limitsHere().tabs };
    await o.draw(safe, o.out, undefined, o.onTenth);
    saveWay(safe);
  }
};

/** The quality of these is the quality of `-crf 18` on the processor, for the eye. */
const NVIDIA = ['-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', '19', '-b:v', '0'];

/** Remotion lets the card write a film by size only. This keeps it by quality, like the processor does. */
const writeOnCard: FfmpegOverrideFn = ({ args }) => {
  const encoder = args.indexOf('libx264');
  if (encoder === -1) return args;
  const crf = args.indexOf('-crf');
  const kept = args.filter((_, i) => crf === -1 || (i !== crf && i !== crf + 1));
  return kept.flatMap((a) => (a === 'libx264' ? ['h264_nvenc', ...NVIDIA] : [a]));
};

export const cardSettings = (way: Way, platform: NodeJS.Platform = process.platform): { chromiumOptions?: ChromiumOptions; ffmpegOverride?: FfmpegOverrideFn } => ({
  ...(way.card ? { chromiumOptions: { gl: platform === 'linux' ? 'angle-egl' as const : 'angle' as const } } : {}),
  ...(way.cardWrites ? { ffmpegOverride: writeOnCard } : {}),
});
