import { join } from 'node:path';
import { ROOT, shown } from '../files';
import { pictureSheet, type Picture } from '../qa/sheet';
import { renderPictures } from '../render';
import { ScenarioSchema } from '../schema';
import { buildTimeline } from '../video/lib/build-timeline';
import { proofShownAt } from '../video/lib/effects';
import { INTRO_FOCUS_FRAME } from '../video/lib/timing';
import { SAMPLE_ID, sampleEvents, sampleScenario } from '../video/sample';
import type { Project } from './load';
import { contrastRows, type ContrastRow } from './theme';

export type LookReport = { contrast: ContrastRow[]; sheet: string };

/** The project's look on a drawn page, before anything is recorded: colors that can be read, and one sheet of pictures. */
export const showLook = async (project: Project): Promise<LookReport> => {
  const { timeline } = buildTimeline({
    scenario: ScenarioSchema.parse(sampleScenario(project.direction, project.id)), events: sampleEvents(project.direction),
    projectId: project.id, dir: project.direction, doneText: project.look.strings.done, inputsHash: SAMPLE_ID,
  });
  const scene = (kind: string) => timeline.scenes.find((s) => s.kind === kind)!;
  const end = (kind: string, before: number) => scene(kind).from + scene(kind).duration - before;
  const dir = join(ROOT, 'status/look', project.id);
  const moments: [string, number][] = [
    ['Intro', INTRO_FOCUS_FRAME + 12], ['Question', end('question', 14)], ['Press, with the frame on it', timeline.clicks[0]!.frame - 4],
    ['Typing', timeline.clicks.at(-1)!.frame - 20], ['Proof', proofShownAt(timeline) + 40], ['Ending', end('outro', 6)],
  ];
  const pictures: Picture[] = moments.map(([label], i) => ({ label, file: join(dir, `${i + 1}.png`) }));
  await renderPictures({ name: `look-${project.id}`, project, timeline, shots: moments.map(([, frame], i) => ({ frame, file: pictures[i]!.file })) });
  const sheet = join(dir, 'look.jpg');
  await pictureSheet({ pictures, title: `${project.name}: how the films will look`, out: sheet, columns: 2 });
  return { contrast: contrastRows(project.look.theme), sheet: shown(sheet) };
};
