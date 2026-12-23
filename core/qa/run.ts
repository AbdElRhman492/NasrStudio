import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT, episodeDir, fileHash, inputsHash, outputFile, readEvents, readScenario, readTimeline, timelineFile, writeText, type Cut } from '../files';
import type { Project } from '../project/load';
import { readRenderReport } from '../render';
import type { EventsDoc, Timeline } from '../schema';
import { measure } from '../sound/loudness';
import { readPcm } from '../sound/pcm';
import { shiftMs } from '../sound/shift';
import { FPS } from '../video/lib/timing';
import { writtenLines } from '../voice/narration';
import { captionChecks, effectChecks, pictureChecks, plannedStillSpans, soundChecks, videoStreamChecks, type Check } from './checks';
import { detect, probe, type VideoInfo } from './ffmpeg';
import { qaReport } from './report';
import { contactSheet, shotsOf } from './sheet';

export type QaResult = { ok: boolean; checks: Check[]; report: string; sheet: string };

const listen = async (id: string, project: Project, t: Timeline, video: string, info: VideoInfo): Promise<Check[]> => {
  const sound = readRenderReport(video)?.sound;
  if (!sound) return [{ name: 'Sound report', ok: false, detail: 'missing. Render the film again' }];
  const [loudness, final, mix] = await Promise.all([measure(video), readPcm(video), readPcm(join(ROOT, sound.mix))]);
  const spokenScenes = sound.voice === null ? [] : writtenLines(readScenario(id), project.look.strings.done).map((l) => l.sceneId);
  return soundChecks(t, { loudness, shiftMs: shiftMs(mix, final), seconds: info.audio?.seconds ?? 0, spokenScenes });
};

const sourceChecks = (id: string, t: Timeline, events: EventsDoc, video: string, cut: Cut): Check[] => {
  const proof = events.events.find((e) => e.type === 'proof');
  const built = readRenderReport(video)?.timelineHash;
  const current = fileHash(timelineFile(id, cut));
  return [
    { name: 'Rendered from this timeline', ok: built === current, detail: built === current ? current : 'the timeline changed after the render. Render again' },
    { name: 'Timeline made from this script and recording', ok: t.inputsHash === inputsHash(id), detail: t.inputsHash },
    { name: 'The proof passed while filming', ok: proof?.passed === true, detail: proof ? JSON.stringify(proof.actual) : 'no proof' },
  ];
};

export const qa = async (id: string, project: Project, cut: Cut): Promise<QaResult> => {
  const video = outputFile(id, cut);
  if (!existsSync(video)) throw new Error(`There is no ${cut} film yet. Make it with: pnpm studio render ${id} --${cut}`);
  const timeline = readTimeline(id, cut);
  const events = readEvents(id);
  const info = await probe(video);

  const checks = [
    ...videoStreamChecks(info, timeline.durationInFrames, cut),
    ...pictureChecks(await detect(video, timeline.durationInFrames / FPS), plannedStillSpans(timeline)),
    ...captionChecks(timeline.captions), ...effectChecks(timeline), ...sourceChecks(id, timeline, events, video, cut),
    ...(cut === 'silent' ? [] : await listen(id, project, timeline, video, info)),
  ];

  const sheet = join(dirname(video), `${id}-${cut}-sheet.jpg`);
  await contactSheet({ video, shots: shotsOf(timeline), title: `${id}, ${cut}`, fps: FPS, out: sheet });

  const notes = ['Two lines at most and the right fonts are checked during the render itself. If a caption is too long or a font is missing, the render stops.'];
  if (events.source === 'synthetic') notes.push('These events were written by hand on a drawn screen. Passing here tests the look. It is no proof that the app did anything.');
  if (cut === 'voiced') notes.push('The computer measures how loud the voice is and where it falls. Whether it sounds right takes a person.');
  const report = join(episodeDir(id), `qa.${cut}.md`);
  writeText(report, qaReport({ id, version: fileHash(video), checks, notes, at: new Date().toISOString().slice(0, 16).replace('T', ' ') }));
  return { ok: checks.every((c) => c.ok), checks, report, sheet };
};
