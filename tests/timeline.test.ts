import { describe, expect, it } from 'vitest';
import { TimelineSchema, type Timeline } from '../core/schema';
import { viewAt } from '../core/video/lib/camera';
import { attentionEffects, proofShownAt } from '../core/video/lib/effects';
import { contains, selectMenuLayout, viewRect } from '../core/video/lib/geometry';
import { stillSpans } from '../core/video/lib/stillness';
import { CAMERA_REST_MS, PRESS_MS, WAIT_SHOWN_MS, frameAtSourceMs, framesToMs, msToFrames, sourceMsAt } from '../core/video/lib/timing';
import { tokensOf } from '../core/video/lib/words';
import { captionFiles } from '../core/timeline-files';
import { DIALOG, NAME, SAVE, TYPE, build, events, film, scenario } from './fixtures';

const scene = (t: Timeline, id: string) => t.scenes.find((s) => s.id === id)!;
const clicks = (t: Timeline, id: string) => t.clicks.filter((c) => c.sceneId === id);
const cameraIn = (t: Timeline, id: string) => t.camera.filter((m) => m.from >= scene(t, id).from && m.from < scene(t, id).from + scene(t, id).duration);

describe('the recording inside the film', () => {
  it('shows a button still there while it is pressed, then goes on', () => {
    const t = film();
    const press = msToFrames(PRESS_MS);
    for (const [id, ms, wait] of [['open', 1000, press], ['name', 2000, 0], ['save', 12000, press]] as const) {
      const at = clicks(t, id)[0]!.frame;
      expect(sourceMsAt(at + wait, t.segments)).toBeCloseTo(ms, 5);
      expect(sourceMsAt(at + wait - 1, t.segments)).toBeLessThan(ms);
    }
  });

  it('does not make people wait for a slow server', () => {
    for (const answerMs of [1500, 5000]) {
      const t = film({ events: events((d) => { d.events[7].atMs = 12000 + answerMs; d.events[8].atMs = 12500 + answerMs; }) });
      const waited = frameAtSourceMs(12000 + answerMs, t.segments) - frameAtSourceMs(12000, t.segments);
      expect(framesToMs(waited)).toBeLessThanOrEqual(WAIT_SHOWN_MS + framesToMs(1));
    }
  });

  it('plays long typing twice as fast, and short typing as it was', () => {
    const rate = (t: Timeline) => t.segments.find((g) => g.from === clicks(t, 'name')[0]!.frame)!.rate;
    expect(rate(film())).toBe(2);
    expect(rate(film({ events: events((d) => { d.events[2].endMs = 3500; }) }))).toBe(1);
  });

  it('draws a list the browser never films, and presses the chosen row', () => {
    const t = film();
    const [menu] = t.selects;
    expect(clicks(t, 'type').map((c) => c.frame)).toEqual([menu!.from, menu!.chooseFrame]);
    expect(sourceMsAt(menu!.chooseFrame, t.segments)).toBeCloseTo(11100, 5);
  });

  it('puts the sound of every key on the frame that shows the letter', () => {
    const t = film({ events: events((d) => { d.events[2].text = 'fern'; d.events[2].typingFromMs = 2400; }) });
    const { frames } = t.typing[0]!;
    expect(frames).toHaveLength(4);
    frames.forEach((f, i) => expect(Math.abs(sourceMsAt(f, t.segments) - (2400 + (i * 7600) / 4))).toBeLessThanOrEqual(framesToMs(1) + 1e-6));
  });

  it('makes no film when the proof failed, a step is missing, or a name is unknown', () => {
    expect(() => film({ events: events((d) => { d.events[8].passed = false; }) })).toThrow(/proof/i);
    expect(() => film({ events: events((d) => { d.events.splice(0, 2); }) })).toThrow(/open/);
    expect(() => film({ events: events((d) => { delete d.labels['a.save']; }) })).toThrow(/a\.save/);
  });

  it('marks a film without a real recording as a draft', () => {
    expect(film().draft).toBe(false);
    expect(film({ events: events((d) => { d.source = 'synthetic'; d.screen = { kind: 'placeholder', id: 'p' }; }) }).draft).toBe(true);
  });
});

describe('the camera and the hand', () => {
  it('never press something outside the picture, and show the opened window whole', () => {
    const t = film();
    for (const c of t.clicks) expect(contains(viewRect(viewAt(t, c.frame), t.viewport), c.rect)).toBe(true);
    const open = scene(t, 'open');
    expect(contains(viewRect(viewAt(t, open.from + open.duration - 1), t.viewport), DIALOG)).toBe(true);
  });

  it('arrive before the press', () => {
    const t = film();
    for (const c of t.clicks) {
      const move = t.cursor.findLast((m) => m.from < c.frame)!;
      expect(move.from + move.duration).toBeLessThan(c.frame);
      expect([move.toX, move.toY]).toEqual([c.x, c.y]);
    }
  });

  it('move together, not one after the other', () => {
    const t = film({ scenario: scenario((s) => { s.steps[0].camera = { zoom: 1, focus: 'full' }; }) });
    const hand = t.cursor.findLast((m) => m.from < clicks(t, 'name')[0]!.frame)!;
    expect(t.camera[0]!.from).toBe(hand.from);
  });

  it('rest between moves, without the film ever standing still', () => {
    const t = film();
    t.camera.slice(1).forEach((m, i) => expect(m.from - (t.camera[i]!.from + t.camera[i]!.duration)).toBeGreaterThanOrEqual(msToFrames(CAMERA_REST_MS)));
    expect(Math.max(...stillSpans(t).map((x) => framesToMs(x.duration)))).toBeLessThanOrEqual(500);
  });

  it('go straight to a field outside the picture, without pulling back first', () => {
    const far = { x: 1100, y: 640, w: 280, h: 38 };
    const t = film({
      scenario: scenario((s) => { s.steps[2].camera = { zoom: 1.6, focus: 'target' }; }),
      events: events((d) => { d.events[1].rect = NAME; d.events[4].rect = far; d.events[5].rect = far; }),
    });
    expect(cameraIn(t, 'type').map((m) => m.view.zoom)).toEqual([1.6]);
  });

  it('keep the whole page for a proof that is too tall to zoom into', () => {
    expect(cameraIn(film(), 'proof')).toHaveLength(1);
    expect(cameraIn(film({ events: events((d) => { d.events[8].rect = { x: 0, y: 139, w: 360, h: 598 }; }) }), 'proof')).toEqual([]);
  });

  it('point at something and keep it lit until the scene ends, without pressing it', () => {
    const t = film({
      scenario: scenario((s) => { Object.assign(s.steps[3], { action: 'point', waitFor: { shown: true } }); }),
      events: events((d) => { d.events[6].type = 'point'; }),
    });
    const lit = t.spotlights.at(-1)!;
    expect(clicks(t, 'save')).toEqual([]);
    expect(lit.rect).toEqual(SAVE);
    expect(lit.from + lit.duration).toBe(scene(t, 'save').from + scene(t, 'save').duration);
  });

  it('light what they point at for long enough to read it, even after a late camera move', () => {
    const t = film({
      scenario: scenario((s) => { Object.assign(s.steps[3], { action: 'point', waitFor: { shown: true }, caption: 'Look', camera: { zoom: 1.6, focus: 'target' } }); }),
      events: events((d) => { d.events[6].type = 'point'; }),
    });
    expect(framesToMs(t.spotlights.at(-1)!.duration)).toBeGreaterThanOrEqual(900);
  });

  it('never ask for attention in more than two places', () => {
    const near = { x: 460, y: 300, w: 60, h: 38 };
    const close = film({
      scenario: scenario((s) => { s.steps[2].camera = { zoom: 1.6, focus: 'target' }; s.steps[2].effects = ['cursor', 'ripple']; }),
      events: events((d) => { d.events[4].rect = near; d.events[5].rect = near; }),
    });
    for (const t of [film(), close]) for (let f = 0; f < t.durationInFrames; f += 1) expect(attentionEffects(t, f).length).toBeLessThanOrEqual(2);
  });

  it('keep an open window in the picture while its fields are filled in', () => {
    const small = { x: 420, y: 160, w: 600, h: 300 };
    const t = film({
      scenario: scenario((s) => { s.steps[1].camera = { zoom: 1.6, focus: 'target' }; }),
      events: events((d) => { d.events[1].rect = small; d.events[2].rect = { ...NAME, y: 400 }; d.events[3].rect = { ...NAME, y: 400 }; }),
    });
    expect(contains(viewRect(viewAt(t, clicks(t, 'name')[0]!.frame + 30), t.viewport), small)).toBe(true);
  });
});

describe('steps that share a scene', () => {
  const shared = scenario((s) => {
    delete s.steps[2].caption;
    s.steps[2].joins = true;
    s.steps[0].camera = { zoom: 1, focus: 'full' };
    s.steps[1].camera = s.steps[2].camera = { zoom: 1.6, focus: 'scene' };
  });

  it('have one number, one caption, and one shot that holds every field', () => {
    const t = film({ scenario: shared });
    expect(t.scenes.filter((x) => x.kind === 'step').map((x) => [x.id, x.index, x.total])).toEqual([['open', 1, 3], ['name', 2, 3], ['save', 3, 3]]);
    expect(t.captions.filter((c) => c.sceneId === 'name')).toHaveLength(1);
    const [move, ...others] = cameraIn(t, 'name');
    expect(others).toEqual([]);
    for (const field of [NAME, TYPE]) expect(contains(viewRect(move!.view, t.viewport), field)).toBe(true);
  });

  it('show a long open list whole', () => {
    const options = Array.from({ length: 7 }, (_, i) => `Kind ${i}`);
    const t = film({ scenario: shared, events: events((d) => { d.events[4].select = { options, chosenIndex: 6 }; }) });
    const { menu } = selectMenuLayout(TYPE, options.length, t.viewport);
    expect(contains(viewRect(viewAt(t, t.selects[0]!.chooseFrame), t.viewport), menu)).toBe(true);
  });
});

describe('the words', () => {
  const audioMs = { question: 9000, open: 7011, name: 500, proof: 6500, outro: 5005 };

  it('begin with their scene and are followed by a short quiet', () => {
    const t = film({ audioMs });
    expect(t.narration.map((n) => n.sceneId)).toEqual(['question', 'open', 'name', 'proof', 'outro']);
    for (const n of t.narration) {
      expect(n.from).toBe(scene(t, n.sceneId).from);
      expect(framesToMs(scene(t, n.sceneId).duration) - n.durationMs).toBeGreaterThanOrEqual(300 - 1e-6);
    }
  });

  it('light up in order while the caption is on the screen', () => {
    const t = film({ audioMs: { open: 2600, name: 1800, type: 1500, save: 1700, proof: 2000 } });
    for (const c of t.captions) {
      expect(c.litAt).toHaveLength(tokensOf(c.text).length);
      expect(c.litAt).toEqual([...c.litAt].sort((a, b) => a - b));
      expect(c.litAt[0]).toBeGreaterThanOrEqual(c.from);
      expect(c.litAt.at(-1)).toBeLessThan(c.from + c.duration);
    }
  });

  /** "Write the name, then the type." The second part is said after one second. */
  const said = (starts = [0, 1000], phrase = 2) => build({
    audioMs: { name: 4000 }, phrasesMs: { name: starts },
    scenario: scenario((s) => { delete s.steps[2].caption; Object.assign(s.steps[2], { joins: true, phrase }); }),
    events: events((d) => { d.events[2].endMs = 4400; d.events[3].atMs = 4450; d.events[4].atMs = 5000; d.events[4].endMs = 5100; d.events[5].atMs = 5200; }),
  });

  it('wait for the hand instead of running ahead of it', () => {
    const { timeline: t } = said();
    const [name, type] = t.narration.filter((n) => n.sceneId === 'name');
    const late = framesToMs(clicks(t, 'name')[1]!.frame - type!.from);
    expect(late).toBeGreaterThanOrEqual(0);
    expect(late).toBeLessThanOrEqual(900);
    expect([name!.startMs, name!.durationMs, type!.startMs + type!.durationMs]).toEqual([0, type!.startMs, 4000]);
    expect(t.cues.map((c) => c.stepId)).toEqual(['name', 'type']);
  });

  it('stay in one piece with a warning when the pauses are not clear, and stop on a wrong number', () => {
    const lost = said([]);
    expect(lost.timeline.narration.filter((n) => n.sceneId === 'name')).toHaveLength(1);
    expect(lost.warnings.join()).toMatch(/name/);
    expect(() => said([0, 1000], 3)).toThrow(/type/);
  });

  it('reach the proof at its real speed when there is time, and mark it only once it is on the screen', () => {
    const t = film({ events: events((d) => { d.events[8].atMs = 17000; }), audioMs: { proof: 9000 } });
    const play = t.segments.find((g) => g.rate > 0 && g.from === scene(t, 'proof').from)!;
    expect(play.rate).toBe(1);
    expect(proofShownAt(t)).toBe(play.from + play.duration);
  });

  it('are split into chapters without a gap', () => {
    const t = film({ scenario: scenario((s) => { s.steps[0].chapter = 'Start'; s.steps[3].chapter = 'Save'; }) });
    expect(t.chapters.map((c) => [c.title, c.from])).toEqual([['Start', scene(t, 'open').from], ['Save', scene(t, 'save').from]]);
    expect(t.chapters[0]!.from + t.chapters[0]!.duration).toBe(t.chapters[1]!.from);
  });
});

it('is valid, whichever direction the language reads', () => {
  for (const dir of ['ltr', 'rtl'] as const) expect(() => TimelineSchema.parse(film({ dir }))).not.toThrow();
});

it('writes subtitles for everything a voice says, also over the title and the ending', () => {
  const audioMs = { question: 3000, open: 1500, name: 1500, type: 1500, save: 1500, proof: 1500, outro: 2000 };
  const [silent, voiced] = [captionFiles(film()).srt, captionFiles(film({ audioMs })).srt];
  expect(silent).not.toContain('How do I add an item?');
  expect(voiced).toMatch(/^1\n00:00:01,[\s\S]*How do I add an item\?\nOne new item\./);
  expect(voiced).toContain('One form is all it takes.');
});
