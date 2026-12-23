import type { EventsDoc, Rect, ScenarioInput } from '../schema';
import words from './sample-words.json';

/**
 * A small made-up page, drawn instead of recorded. `pnpm studio theme` uses it to show colors, fonts and the logo before there is any recording.
 * A film made from it is always marked as a draft.
 */
export const SAMPLE_ID = 'sample';
const W = 1280;
const H = 720;
export type Dir = 'ltr' | 'rtl';
export const sampleWords = (dir: Dir) => words[dir];

/** Positions for a left-to-right page. A right-to-left page is its mirror image. */
const PLACES = {
  menu: { x: 0, y: 0, w: 212, h: H }, main: { x: 212, y: 0, w: W - 212, h: H },
  add: { x: 1092, y: 32, w: 148, h: 44 }, dialog: { x: 420, y: 190, w: 440, h: 268 },
  name: { x: 448, y: 296, w: 384, h: 46 }, save: { x: 706, y: 384, w: 126, h: 46 }, row: { x: 252, y: 150, w: 988, h: 58 },
} satisfies Record<string, Rect>;
export type Place = keyof typeof PLACES;
export const samplePlace = (name: Place, dir: Dir): Rect => {
  const r = PLACES[name];
  return dir === 'rtl' ? { ...r, x: W - r.x - r.w } : r;
};
export const SAMPLE_ROW_STEP = 66;

/** When things happen, in milliseconds of the made-up recording. */
export const SAMPLE_AT = { open: 700, typeFrom: 2300, typeTo: 3300, save: 4300, end: 6200 };

export const sampleScenario = (dir: Dir, project: string): ScenarioInput => {
  const t = sampleWords(dir);
  return {
    schemaVersion: 1, id: SAMPLE_ID, project, title: t.title, result: t.result, summary: t.summary, features: [SAMPLE_ID],
    steps: [
      { id: 'open', action: 'click', target: { role: 'button', name: t.add }, waitFor: { dialog: t.dialog }, caption: t.open, camera: { zoom: 1.3, focus: 'target' }, effects: ['cursor', 'ripple', 'spotlight'] },
      { id: 'name', action: 'fill', target: { role: 'textbox', name: t.name }, value: t.value, waitFor: { fieldUpdated: true }, caption: t.type, camera: { zoom: 1.5, focus: 'scene' } },
      { id: 'save', joins: true, phrase: 2, action: 'click', target: { role: 'button', name: t.save }, waitFor: { dialogClosed: t.dialog }, camera: { zoom: 1.5, focus: 'scene' } },
    ],
    proof: { expect: { name: t.value }, caption: t.done },
  };
};

export const sampleEvents = (dir: Dir): EventsDoc => {
  const at = (name: Place) => samplePlace(name, dir);
  const mid = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const t = sampleWords(dir);
  return {
    schemaVersion: 1, episodeId: SAMPLE_ID, source: 'synthetic', viewport: { width: W, height: H, scale: 1 },
    screen: { kind: 'placeholder', id: SAMPLE_ID }, capturedAt: '2026-01-01T00:00:00.000Z', labels: {},
    events: [
      { type: 'click', stepId: 'open', atMs: SAMPLE_AT.open, rect: at('add'), point: mid(at('add')), area: at('main'), avoid: [] },
      { type: 'result', stepId: 'open', atMs: SAMPLE_AT.open + 260, rect: at('dialog') },
      { type: 'fill', stepId: 'name', atMs: SAMPLE_AT.typeFrom - 300, typingFromMs: SAMPLE_AT.typeFrom, endMs: SAMPLE_AT.typeTo, rect: at('name'), point: mid(at('name')), text: t.value, avoid: [] },
      { type: 'result', stepId: 'name', atMs: SAMPLE_AT.typeTo + 40, rect: at('name') },
      { type: 'click', stepId: 'save', atMs: SAMPLE_AT.save, rect: at('save'), point: mid(at('save')), avoid: [] },
      { type: 'result', stepId: 'save', atMs: SAMPLE_AT.save + 260 },
      { type: 'proof', atMs: SAMPLE_AT.end, passed: true, actual: { name: t.value }, rect: at('row') },
    ],
  };
};
