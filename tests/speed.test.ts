import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('speed'));
const { put, remove } = await import('./workspace');
const { cardSettings, drawFilm, fastestWay, mostTabs, savedWay, saveWay } = await import('../core/speed');
type Way = import('../core/speed').Way;
type Draw = import('../core/speed').Draw;

const saved = join(root, '.cache/speed.json');
beforeEach(() => remove(saved));
afterAll(() => {
  vi.unstubAllEnvs();
  remove(root);
});

/** A computer that needs this many seconds for each way of drawing. */
const computer = (seconds: (way: Way) => number | null) => {
  const tried: Way[] = [];
  return { tried, time: async (way: Way) => { tried.push(way); return seconds(way); } };
};
const LIMITS = { tabs: 2, mostTabs: 8, card: true, cardWrites: true };

describe('the fastest way to draw on a computer', () => {
  it('gives everything to a strong graphics card, and adds tabs for as long as that helps', async () => {
    const { time } = computer((w) => (w.card ? 4 : 20) + (w.cardWrites ? 0 : 6) + Math.abs(w.tabs - 5));
    expect(await fastestWay({ ...LIMITS, time })).toEqual({ card: true, cardWrites: true, tabs: 5 });
  });
  it('stays with the processor when the card is slower, or barely faster', async () => {
    for (const card of [14, 9.8]) {
      const { time } = computer((w) => (w.card || w.cardWrites ? card : 10) + w.tabs);
      expect(await fastestWay({ ...LIMITS, time })).toEqual({ card: false, cardWrites: false, tabs: 2 });
    }
  });
  it('leaves out a way that does not work here, and still tries the others', async () => {
    const { time } = computer((w) => (w.card ? null : (w.cardWrites ? 5 : 10) + w.tabs));
    expect(await fastestWay({ ...LIMITS, time })).toEqual({ card: false, cardWrites: true, tabs: 2 });
  });
  it('never opens more tabs than it was told to, and never touches a card it has to leave alone', async () => {
    const { time, tried } = computer((w) => 10 / w.tabs);
    expect(await fastestWay({ tabs: 2, mostTabs: 3, card: false, cardWrites: false, time })).toEqual({ card: false, cardWrites: false, tabs: 3 });
    expect(tried.some((w) => w.card || w.cardWrites)).toBe(false);
  });
  it('draws nothing at all when there is only one way left', async () => {
    const { time, tried } = computer(() => 10);
    expect(await fastestWay({ tabs: 1, mostTabs: 1, card: false, cardWrites: false, time })).toEqual({ card: false, cardWrites: false, tabs: 1 });
    expect(tried).toEqual([]);
  });
  it('says what is wrong when even the processor cannot draw the film', async () => {
    await expect(fastestWay({ ...LIMITS, time: async () => null })).rejects.toThrow(/could not be drawn/);
  });
});

describe('the number of tabs', () => {
  it.each([[10, 16, 4], [16, 32, 8], [64, 128, 8], [8, 8, 2], [2, 4, 1]])('%i cores and %iGB of memory carry %i at most', (cores, gb, most) =>
    expect(mostTabs(cores, gb)).toBe(most));
});

describe('what a computer remembers', () => {
  const way: Way = { card: true, cardWrites: false, tabs: 4 };
  it('is used again, and read from no other computer', () => {
    expect(savedWay()).toBeUndefined();
    saveWay(way);
    expect(savedWay()).toEqual(way);
    put(saved, { computer: 'another one', way });
    expect(savedWay()).toBeUndefined();
  });
  it('is measured again when the file cannot be read', () => {
    put(saved, '{ "computer"');
    expect(savedWay()).toBeUndefined();
  });
  it('is measured again after a change in .env', () => {
    saveWay(way);
    vi.stubEnv('STUDIO_GRAPHICS_CARD', 'off');
    expect(savedWay()).toBeUndefined();
    vi.unstubAllEnvs();
    // No computer starts at this number by itself. A small one starts at 1, and asking it for 1 changes nothing.
    vi.stubEnv('STUDIO_RENDER_TABS', '7');
    expect(savedWay()).toBeUndefined();
    vi.unstubAllEnvs();
    expect(savedWay()).toEqual(way);
  });
});

describe('drawing a film', () => {
  const PROCESSOR: Way = { card: false, cardWrites: false, tabs: 2 };
  /** Every frame costs a second, and half a second on the card. `stops` says when the card gives up. */
  const film = async (o: { likeness?: number; stops?: (frames?: [number, number]) => boolean } = {}) => {
    const drawn: { way: Way; frames?: [number, number] }[] = [];
    const draw: Draw = async (way, _, frames) => {
      drawn.push({ way, ...(frames ? { frames } : {}) });
      if (way.card && o.stops?.(frames)) throw new Error('the card stopped');
      vi.advanceTimersByTime((frames ? frames[1] - frames[0] + 1 : 600) * (way.card ? 500 : 1000));
    };
    await drawFilm({ draw, out: 'film.mp4', frames: 600, likeness: async () => o.likeness ?? 0.995, onTenth: () => undefined });
    return { drawn, whole: drawn.filter((d) => !d.frames).map((d) => d.way) };
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.stubEnv('STUDIO_RENDER_TABS', '2');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('measures on the middle of the first film only, and draws all of it the fastest way', async () => {
    const first = await film();
    expect(first.drawn.filter((d) => d.frames && d.frames[1] - d.frames[0] === 89).every((d) => d.frames![0] === 255)).toBe(true);
    expect(first.whole).toEqual([{ ...PROCESSOR, card: true }]);
    expect((await film()).drawn).toEqual([{ way: { ...PROCESSOR, card: true } }]);
  });
  it('does not take a faster way that gives another picture', async () => {
    expect((await film({ likeness: 0.9 })).whole).toEqual([PROCESSOR]);
  });
  it('finishes the film without the card when the card stops in the middle of it, and remembers that', async () => {
    expect((await film({ stops: (frames) => !frames })).whole).toEqual([{ ...PROCESSOR, card: true }, PROCESSOR]);
    expect(savedWay()).toEqual(PROCESSOR);
  });
  it('shows what is wrong with the film when it has nothing to do with the card', async () => {
    // The caption comes after the few pictures that only warm up the browser.
    const draw: Draw = async (_, __, frames) => { if (!frames || frames[1] - frames[0] > 20) throw new Error('This caption takes 3 lines'); };
    await expect(drawFilm({ draw, out: 'film.mp4', frames: 600, likeness: async () => 1, onTenth: () => undefined })).rejects.toThrow(/3 lines/);
    expect(savedWay()).toBeUndefined();
  });
});

describe('the settings of the graphics card', () => {
  const args = ['-i', 'remotion', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', 'film.mp4'];
  it('writes the film on an NVIDIA card with the same kind of quality setting', () => {
    const { ffmpegOverride } = cardSettings({ card: true, cardWrites: true, tabs: 2 }, 'win32');
    const changed = ffmpegOverride!({ type: 'pre-stitcher', args });
    expect(changed.join(' ')).toMatch(/-c:v h264_nvenc .*-cq 19 .*film\.mp4$/);
    expect(changed).not.toContain('-crf');
    expect(ffmpegOverride!({ type: 'stitcher', args: ['-i', 'a.mp4', '-c:v', 'copy', 'film.mp4'] })).toEqual(['-i', 'a.mp4', '-c:v', 'copy', 'film.mp4']);
  });
  it('asks the browser for the card of each system, and for nothing when the processor draws', () => {
    const gl = (platform: NodeJS.Platform, card = true) => cardSettings({ card, cardWrites: false, tabs: 2 }, platform).chromiumOptions?.gl;
    expect([gl('darwin'), gl('win32'), gl('linux')]).toEqual(['angle', 'angle', 'angle-egl']);
    expect(gl('win32', false)).toBeUndefined();
    expect(cardSettings({ card: true, cardWrites: false, tabs: 2 }, 'win32').ffmpegOverride).toBeUndefined();
  });
});
