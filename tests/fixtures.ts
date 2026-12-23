import { EventsSchema, ScenarioSchema, type EventsDoc, type Scenario } from '../core/schema';
import { buildTimeline, type BuildInput } from '../core/video/lib/build-timeline';

export const LABELS = { 'a.new': 'New item', 'a.name': 'Name', 'a.type': 'Type', 'a.frame': 'Frame', 'a.save': 'Save' };
export const NEW = { x: 60, y: 30, w: 120, h: 36 };
export const DIALOG = { x: 420, y: 120, w: 600, h: 480 };
export const NAME = { x: 700, y: 220, w: 280, h: 38 };
export const TYPE = { x: 440, y: 220, w: 240, h: 38 };
export const SAVE = { x: 440, y: 540, w: 100, h: 38 };

/** A small episode with a press, some typing, a list and a proof. Change what the test is about, and leave the rest. */
export const rawScenario = (change: (s: any) => void = () => undefined): any => {
  const s = {
    schemaVersion: 1, id: 'sample', project: 'p', title: 'How do I add an item?', result: 'One new item.', summary: 'One form is all it takes.', startPath: '/items', features: ['items.add'],
    steps: [
      { id: 'open', action: 'click', target: { role: 'button', name: '{{a.new}}' }, waitFor: { dialog: '{{a.new}}' }, caption: 'Press {{a.new}}', camera: { zoom: 1.4, focus: 'target' }, effects: ['cursor', 'ripple', 'spotlight'] },
      { id: 'name', action: 'fill', value: 'x', target: { role: 'textbox', name: '{{a.name}}' }, waitFor: { fieldUpdated: true }, caption: 'Write the name', camera: { zoom: 1.6, focus: 'target' } },
      { id: 'type', action: 'select', option: '{{a.frame}}', target: { role: 'combobox', name: '{{a.type}}' }, waitFor: { fieldUpdated: true }, caption: 'Choose the type' },
      { id: 'save', action: 'click', target: { role: 'button', name: '{{a.save}}' }, waitFor: { dialogClosed: '{{a.new}}' }, caption: 'Press {{a.save}}' },
    ],
    proof: { expect: { price: '$18.50' } },
  };
  change(s);
  return s;
};
export const scenario = (change?: (s: any) => void): Scenario => ScenarioSchema.parse(rawScenario(change));

export const rawEvents = (change: (e: any) => void = () => undefined): any => {
  const doc = {
    schemaVersion: 1, episodeId: 'sample', source: 'capture', viewport: { width: 1440, height: 810, scale: 1 },
    screen: { kind: 'video', file: 'raw/screen.mp4', durationMs: 60000 }, capturedAt: '2026-01-01T12:00:00.000Z', labels: { ...LABELS },
    events: [
      { type: 'click', stepId: 'open', atMs: 1000, rect: NEW },
      { type: 'result', stepId: 'open', atMs: 1300, rect: DIALOG },
      { type: 'fill', stepId: 'name', atMs: 2000, endMs: 10000, rect: NAME, text: 'x' },
      { type: 'result', stepId: 'name', atMs: 10050, rect: NAME },
      { type: 'select', stepId: 'type', atMs: 11000, endMs: 11100, rect: TYPE, select: { options: ['Frame', 'Lens'], chosenIndex: 0 } },
      { type: 'result', stepId: 'type', atMs: 11200, rect: TYPE },
      { type: 'click', stepId: 'save', atMs: 12000, rect: SAVE },
      { type: 'result', stepId: 'save', atMs: 12400 },
      { type: 'proof', atMs: 13000, passed: true, actual: { price: '$18.50' }, rect: { x: 200, y: 200, w: 400, h: 80 } },
    ],
  };
  change(doc);
  return doc;
};
export const events = (change?: (e: any) => void): EventsDoc => EventsSchema.parse(rawEvents(change));

export const build = (o: Partial<BuildInput> = {}) =>
  buildTimeline({ scenario: scenario(), events: events(), projectId: 'p', dir: 'ltr', doneText: 'Done.', inputsHash: 'h', ...o });
export const film = (o?: Partial<BuildInput>) => build(o).timeline;
