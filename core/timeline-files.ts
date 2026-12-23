import { join } from 'node:path';
import { serializeSrt, type Caption } from '@remotion/captions';
import { captionsFile, episodeDir, inputsHash, readEvents, readScenario, timelineFile, writeJson, writeText } from './files';
import type { Project } from './project/load';
import { quoted, resolveText, type EventsDoc, type Scenario, type Timeline } from './schema';
import { buildTimeline } from './video/lib/build-timeline';
import { framesToMs } from './video/lib/timing';
import { episodeTips } from './video/lib/tips';
import { writtenLines, type Narration } from './voice/narration';

const vttTime = (ms: number) => new Date(Math.round(ms)).toISOString().slice(11, 23);

/** The title and the ending are pictures of words, so they are not captions. When a voice reads them, the subtitles have to say so too. */
const spokenCards = (t: Timeline): { from: number; duration: number; text: string }[] =>
  t.scenes.flatMap((s) => {
    const text = s.kind === 'question' ? [s.title, s.result].filter(Boolean).join('\n') : s.kind === 'outro' ? s.summary : undefined;
    return text && t.narration.some((n) => n.sceneId === s.id) ? [{ from: s.from, duration: s.duration, text }] : [];
  });

export const captionFiles = (t: Timeline): { srt: string; vtt: string } => {
  const lines = [...t.captions, ...spokenCards(t)].sort((a, b) => a.from - b.from);
  const captions: Caption[] = lines.map((c) => ({
    text: quoted(c.text), startMs: framesToMs(c.from), endMs: framesToMs(c.from + c.duration), timestampMs: null, confidence: null,
  }));
  const cues = captions.map((c) => `${vttTime(c.startMs)} --> ${vttTime(c.endMs)}\n${c.text}`);
  return { srt: `${serializeSrt({ lines: captions.map((c) => [c]) })}\n`, vtt: `WEBVTT\n\n${cues.join('\n\n')}\n` };
};

/** The words of every scene, ready to read out loud. Each file name you need for your own recordings is above its sentence. */
const readingScript = (s: Scenario, e: EventsDoc, doneText: string): string =>
  `${writtenLines(s, doneText).map((l) => `${l.sceneId}.wav\n${quoted(resolveText(l.written, e.labels))}`).join('\n\n')}\n`;

/** Without `narration` this makes the timeline that `silent` and `effects` share. It is always built again, so it is never edited by hand. */
export const writeTimeline = (id: string, project: Project, narration?: Narration): Timeline => {
  const scenario = readScenario(id);
  const events = readEvents(id);
  const byScene = <T>(pick: (l: Narration['lines'][number]) => T) => narration && Object.fromEntries(narration.lines.map((l) => [l.sceneId, pick(l)]));
  const { timeline, warnings } = buildTimeline({
    scenario, events, projectId: project.id, dir: project.direction, doneText: project.look.strings.done, inputsHash: inputsHash(id),
    audioMs: byScene((l) => l.durationMs), phrasesMs: byScene((l) => l.phrasesMs),
  });
  const cut = narration ? 'voiced' : 'silent';
  const { srt, vtt } = captionFiles(timeline);
  writeJson(timelineFile(id, cut), timeline);
  writeText(captionsFile(id, cut, 'srt'), srt);
  writeText(captionsFile(id, cut, 'vtt'), vtt);
  writeText(join(episodeDir(id), 'words.txt'), readingScript(scenario, events, project.look.strings.done));
  warnings.forEach((w) => console.warn(`Note: ${w}`));
  episodeTips(scenario, events.labels, timeline.durationInFrames / timeline.fps).forEach((tip) => console.log(`Tip: ${tip}`));
  return timeline;
};
