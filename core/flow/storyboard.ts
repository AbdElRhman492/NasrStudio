import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { emptyDir, episodeDir, readJson, readScenario } from '../files';
import type { Project } from '../project/load';
import { pictureSheet } from '../qa/sheet';
import { renderPictures } from '../render';
import { EventsSchema, sceneGroups, type Scenario, type Timeline } from '../schema';
import { buildTimeline } from '../video/lib/build-timeline';
import { proofShownAt } from '../video/lib/effects';

/** Just before the press: the hand has arrived, the light is on, and the screen has not answered yet. */
const BEFORE_PRESS = 2;
/** Late enough for the words and the camera to have arrived, and before the next scene begins. */
const BEFORE_END = 12;
/** The tick at the proof needs this long to be drawn. */
const AFTER_PROOF = 40;

const factsFile = (id: string) => join(episodeDir(id), 'rehearsal', 'events.json');
const storyboardDir = (id: string) => join(episodeDir(id), 'storyboard');
export const storyboardFile = (id: string) => join(storyboardDir(id), 'storyboard.jpg');

/** A rehearsal is not kept in git, so its pictures can be missing although it is finished. */
export const canDraw = (id: string): boolean => existsSync(factsFile(id));

type Moment = { frame: number; scene: string; label: string };

/** The moments that tell the story: the title, every press and what it brought, every form once it is filled in, the proof, and the ending. */
export const momentsOf = (scenario: Scenario, t: Timeline): Moment[] => {
  const groups = new Map(sceneGroups(scenario).map((g) => [g.head.id, g.steps]));
  return t.scenes.flatMap((s, i): Moment[] => {
    const end = { frame: s.from + s.duration - BEFORE_END, scene: s.id };
    if (s.kind === 'intro') return [];
    if (s.kind === 'question') return [{ ...end, label: 'Title' }];
    if (s.kind === 'outro') return [{ ...end, label: 'Ending' }];
    if (s.kind === 'proof') return [{ frame: Math.min(proofShownAt(t) + AFTER_PROOF, s.from + s.duration - 1), scene: s.id, label: 'Proof' }];
    const steps = groups.get(s.id) ?? [];
    const clicks = t.clicks.filter((c) => c.sceneId === s.id);
    const name = `Scene ${s.index} of ${s.total}`;
    let used = 0;
    const presses = steps.flatMap((step) => {
      const click = clicks[used];
      // A list is pressed twice: once to open it, and once to choose.
      used += step.action === 'select' ? 2 : step.action === 'point' || step.action === 'goto' ? 0 : 1;
      return click && (step.action === 'click' || step.action === 'press') ? [{ frame: Math.max(s.from, click.frame - BEFORE_PRESS), scene: s.id, label: `${name}, press` }] : [];
    });
    const last = steps.at(-1)?.action;
    if (last !== 'click' && last !== 'press') return [...presses, { ...end, label: name }];
    // The proof right after a press is what the press brought.
    return t.scenes[i + 1]?.kind === 'proof' ? presses : [...presses, { ...end, label: `${name}, after` }];
  });
};

/** The film as pictures, before there is a film. It reads the rehearsal, and never touches the recording or anything made from it. */
export const drawStoryboard = async (id: string, project: Project): Promise<string> => {
  const scenario = readScenario(id);
  const { timeline } = buildTimeline({
    scenario, events: readJson(factsFile(id), EventsSchema), projectId: project.id, dir: project.direction, doneText: project.look.strings.done, inputsHash: 'storyboard',
  });
  const dir = storyboardDir(id);
  const moments = momentsOf(scenario, timeline).map((m, i) => ({ ...m, file: join(dir, `${String(i + 1).padStart(2, '0')}-${m.scene}.png`) }));
  emptyDir(dir);
  await renderPictures({ name: `${id}-storyboard`, project, timeline, shots: moments });
  const out = storyboardFile(id);
  await pictureSheet({ pictures: moments.map(({ file, label }, i) => ({ file, label: `${i + 1}. ${label}` })), title: scenario.title, out, dir: project.direction });
  return out;
};
