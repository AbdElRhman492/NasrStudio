import { describe, expect, it } from 'vitest';
import { EventsSchema, ScenarioSchema, TimelineSchema, scenarioKeys } from '../core/schema';
import { film, rawEvents, rawScenario, scenario } from './fixtures';

const accepts = (change: (s: any) => void) => ScenarioSchema.safeParse(rawScenario(change)).success;
const first = (patch: object) => accepts((s) => Object.assign(s.steps[0], patch));

describe('a script', () => {
  it('is accepted when every step says what to press and what to wait for', () => expect(accepts(() => undefined)).toBe(true));

  it.each([
    ['coordinates', { target: { x: 10, y: 20 } }],
    ['coordinates beside a name', { target: { role: 'button', name: 'Save', x: 10, y: 20 } }],
    ['a guess between two buttons with one name', { target: { role: 'button', name: 'Save', nth: 1 } }],
    ['nothing to wait for', { waitFor: undefined }],
    ['a fixed delay', { waitFor: { ms: 500 } }],
    ['a delay beside a real condition', { waitFor: { dialog: 'New', ms: 500 } }],
    ['a zoom that would blur the recording', { camera: { zoom: 2.1, focus: 'target' } }],
    ['an action nobody knows', { action: 'wait' }],
  ])('is refused with %s', (_, patch) => expect(first(patch)).toBe(false));

  it('can point at one row of a repeated field, when it says how many rows there are', () => {
    const row = (value: object) => first({ target: { role: 'button', name: 'Edit', row: value } });
    expect([row({ at: 2, of: 2 }), row({ at: 2 }), row({ at: 3, of: 2 })]).toEqual([true, false, false]);
  });

  it('keeps the words of a shared scene on its first step', () => {
    const joined = (patch: object, start: object = {}) => accepts((s) => {
      Object.assign(s.steps[1], start);
      delete s.steps[2].caption;
      Object.assign(s.steps[2], { joins: true, ...patch });
    });
    expect(joined({})).toBe(true);
    expect(joined({ joins: false })).toBe(false);
    expect(joined({ caption: 'More words' })).toBe(false);
    expect(joined({ phrase: 2 }, { phrase: 2 })).toBe(true);
    expect(joined({ phrase: 1 }, { phrase: 2 })).toBe(false);
  });

  it('is refused without a proof, or with a step id used twice', () => {
    expect(accepts((s) => { delete s.proof; })).toBe(false);
    expect(accepts((s) => { s.proof.expect = {}; })).toBe(false);
    expect(accepts((s) => { s.steps[1].id = 'open'; })).toBe(false);
  });

  it('lists every dictionary key it depends on, once', () => expect(scenarioKeys(scenario()).sort()).toEqual(['a.frame', 'a.name', 'a.new', 'a.save', 'a.type']));
});

describe('a recording', () => {
  const ok = (change: (e: any) => void) => EventsSchema.safeParse(rawEvents(change)).success;
  it('is accepted when it is clean', () => expect(ok(() => undefined)).toBe(true));
  it.each<[string, (e: any) => void]>([
    ['times that go backwards', (e) => { e.events[1].atMs = 900; }],
    ['a press without the place of its button', (e) => { delete e.events[0].rect; }],
    ['a button outside the page', (e) => { e.events[0].rect = { ...e.events[0].rect, x: 1400 }; }],
    ['a step without a result', (e) => { e.events.splice(1, 1); }],
    ['an event after the end', (e) => { e.events[8].atMs = 90000; }],
    ['a list without its options', (e) => { delete e.events[4].select; }],
    ['a choice that is not in the list', (e) => { e.events[4].select.chosenIndex = 2; }],
    ['made-up events over a real video', (e) => { e.source = 'synthetic'; }],
    ['a rehearsal that says it is a recording', (e) => { e.screen = { kind: 'pictures', pictures: [{ file: 'rehearsal/moments/001.png', atMs: 0 }] }; }],
    ['pictures in the wrong order', (e) => { e.source = 'rehearsal'; e.screen = { kind: 'pictures', pictures: [{ file: 'a.png', atMs: 900 }, { file: 'b.png', atMs: 100 }] }; }],
  ])('is refused with %s', (_, change) => expect(ok(change)).toBe(false));
});

describe('a timeline', () => {
  const ok = (change: (t: any) => void) => {
    const t = structuredClone(film());
    change(t);
    return TimelineSchema.safeParse(t).success;
  };
  it('is accepted when scenes and recording follow each other', () => expect(ok(() => undefined)).toBe(true));
  it.each<[string, (t: any) => void]>([
    ['a gap between scenes', (t) => { t.scenes[1].from += 5; }],
    ['a wrong total length', (t) => { t.durationInFrames -= 10; }],
    ['a hole in the recording', (t) => { t.segments[0].duration -= 1; }],
    ['captions on top of each other', (t) => { t.captions[1].from -= 5; }],
    ['a speed above 8', (t) => { t.segments[0].rate = 9; }],
  ])('is refused with %s', (_, change) => expect(ok(change)).toBe(false));
});
