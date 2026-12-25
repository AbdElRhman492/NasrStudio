import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('render'));
const { put, remove } = await import('./workspace');
const { loadProject } = await import('../core/project/load');
const { renderPictures } = await import('../core/render');
const { ScenarioSchema } = await import('../core/schema');
const { buildTimeline } = await import('../core/video/lib/build-timeline');
const { SAMPLE_AT, sampleEvents, sampleScenario } = await import('../core/video/sample');

const project = (id: string, language: string, theme: object = {}) => {
  put(join(root, `projects/${id}/project.json`), { schemaVersion: 1, id, name: 'Sample', repo: '.', url: 'http://localhost:3000', language });
  put(join(root, `projects/${id}/theme.json`), { accent: '#1F6F4A', ...theme });
};
/** Draws the middle of the first step, or of another scene, and returns the picture as a grid of 96 by 54 points, each with its red, green and blue. */
const draw = async (id: string, change: (s: ReturnType<typeof sampleScenario>) => void = () => undefined, kind = 'step'): Promise<Buffer> => {
  const p = await loadProject(id);
  const scenario = sampleScenario(p.direction, id);
  change(scenario);
  const { timeline } = buildTimeline({ scenario: ScenarioSchema.parse(scenario), events: sampleEvents(p.direction), projectId: id, dir: p.direction, doneText: 'Done.', inputsHash: 'x' });
  const file = join(root, `${id}.png`);
  const scene = timeline.scenes.find((s) => s.kind === kind)!;
  await renderPictures({ name: id, project: p, timeline, shots: [{ frame: scene.from + Math.round(scene.duration / 2), file }] });
  return execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=96:54,format=rgb24', '-f', 'rawvideo', '-']);
};
/** How yellow the row of the captions gets, between two shares of the width. The badge of a draft is the only yellow thing there. */
const yellow = (grid: Buffer, from: number, to: number) => {
  const points = Array.from({ length: 96 * 54 }, (_, i) => i).filter((i) => i % 96 >= from * 96 && i % 96 < to * 96 && i >= 96 * 47);
  return Math.max(...points.map((i) => grid[i * 3]! - grid[i * 3 + 2]!));
};

beforeAll(() => {
  project('left', 'en');
  project('right', 'ar');
  project('plain', 'en', { signs: false });
  put(join(root, 'projects/broken/fonts/bad.woff2'), 'this is not a font');
  project('broken', 'en', { fonts: { main: '"Bad"', files: [{ family: 'Bad', file: 'fonts/bad.woff2' }] } });
});
afterAll(() => remove(root));

it('draws a film in both directions', async () => {
  const [left, right] = [await draw('left'), await draw('right')];
  expect(new Set(left).size).toBeGreaterThan(40);
  // The badge stands at the end of the line: on the right in English, on the left in Arabic.
  const ends = (g: Buffer) => [yellow(g, 0.02, 0.14), yellow(g, 0.86, 0.98)] as const;
  expect(ends(left)[1]).toBeGreaterThan(ends(left)[0] + 20);
  expect(ends(right)[0]).toBeGreaterThan(ends(right)[1] + 20);
});

it('draws the page from the pictures of a rehearsal, each one from the moment it was taken', async () => {
  const p = await loadProject('plain');
  const { timeline } = buildTimeline({ scenario: ScenarioSchema.parse(sampleScenario('ltr', 'plain')), events: sampleEvents('ltr'), projectId: 'plain', dir: 'ltr', doneText: 'Done.', inputsHash: 'x' });
  const file = (color: string) => `rehearsal/moments/${color}.png`;
  for (const color of ['red', 'blue']) {
    mkdirSync(join(root, 'episodes/sample/rehearsal/moments'), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=${color}:s=1280x720`, '-frames:v', '1', join(root, 'episodes/sample', file(color))]);
  }
  timeline.screen = { kind: 'pictures', pictures: [{ file: file('red'), atMs: 0 }, { file: file('blue'), atMs: SAMPLE_AT.save }] };
  const proof = timeline.scenes.find((s) => s.kind === 'proof')!;
  const shots = [timeline.clicks[0]!.frame - 2, proof.from + 20].map((frame, i) => ({ frame, file: join(root, `picture-${i}.png`) }));
  await renderPictures({ name: 'pictures', project: p, timeline, shots });
  const colors = shots.map((s) => [...execFileSync('ffmpeg', ['-v', 'error', '-i', s.file, '-vf', 'crop=40:40:1000:300,scale=1:1,format=rgb24', '-f', 'rawvideo', '-'])]);
  expect(colors[0]![0]).toBeGreaterThan(colors[0]![2]! + 60);
  expect(colors[1]![2]).toBeGreaterThan(colors[1]![0]! + 60);
});

it('puts the small signs around the words of the opening, and never around a step', async () => {
  const apart = async (kind: string) => {
    const [signs, plain] = [await draw('left', undefined, kind), await draw('plain', undefined, kind)];
    return Math.max(...signs.map((v, i) => Math.abs(v - plain[i]!)));
  };
  expect(await apart('question')).toBeGreaterThan(10);
  expect(await apart('step')).toBe(0);
});

it('stops at a caption that does not fit, instead of cutting it', async () => {
  await expect(draw('left', (s) => { s.steps[0]!.caption = 'Press [[New item]] '.concat('and read every word of this sentence '.repeat(6)); })).rejects.toThrow(/the limit is 2/);
});

it('stops at a font that does not load, instead of using another one', async () => {
  await expect(draw('broken')).rejects.toThrow(/font|Bad/i);
});
