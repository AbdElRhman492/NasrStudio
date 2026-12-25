import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { capture, rehearse } from '../capture/capture';
import { captionsFile, episodeDir, outputFile, readScenario, shown } from '../files';
import { pickLabels } from '../labels';
import { assertRoomToWork } from '../preflight';
import { loadLabels, resetData, type Project } from '../project/load';
import { qa } from '../qa/run';
import { renderVideo } from '../render';
import { scenarioKeys } from '../schema';
import { writeTimeline } from '../timeline-files';
import { episodeLines, narrate, type NarrationRun } from '../voice/narration';
import { quote } from '../voice/takes';
import { IMPORT, readVoice } from '../voice/voices';
import type { Work } from './run';
import { saveProgress } from './progress';
import { rehearsalHash, releaseFile } from './stages';
import { canDraw, drawStoryboard } from './storyboard';

/** The data goes back to its start before each take and after it. A take that worked is not lost because the second reset failed. */
export const onFreshData = async <T>(project: Project, work: () => Promise<T>): Promise<T> => {
  await resetData(project);
  try {
    return await work();
  } finally {
    await resetData(project).catch((err: unknown) => console.warn(`Note: the test data was not put back afterwards: ${err instanceof Error ? err.message : String(err)}`));
  }
};

export const voiceOf = (project: Project, asked?: string): string => {
  const id = asked ?? project.voice;
  if (!id) throw new Error('No voice was chosen. Set `voice` in project.json, or add --voice <name>. Prompt 09 sets one up: prompts/09-voice.md');
  return id;
};

/** The real work of each stage, made of the same commands you can run by hand. */
export const studioWork = (project: Project): Work => {
  const say = (id: string, maxCredits?: number): Promise<NarrationRun> => narrate({ id, project, voiceId: voiceOf(project), maxCredits });
  const rehearsed = async (id: string) => {
    const { pictures, revision } = await onFreshData(project, () => rehearse({ scenario: readScenario(id), project, dir: episodeDir(id) }));
    return { pictures: pictures.map(shown), ...(revision ? { revision } : {}) };
  };
  return {
    rehearse: rehearsed,
    storyboard: async (id) => {
      if (!canDraw(id)) saveProgress(id, { rehearsal: { script: rehearsalHash(readScenario(id)), ...(await rehearsed(id)), at: new Date().toISOString() } });
      return shown(await drawStoryboard(id, project));
    },
    cost: async (id) => {
      const voiceId = voiceOf(project);
      const voice = voiceId === IMPORT ? null : readVoice(project, voiceId);
      if (voice?.provider !== 'elevenlabs') return 0;
      const scenario = readScenario(id);
      const labels = pickLabels(await loadLabels(project), scenarioKeys(scenario), scenario.values);
      return (await quote(project, voice, episodeLines(project, scenario, labels))).credits;
    },
    record: async (id) => {
      assertRoomToWork();
      await onFreshData(project, () => capture({ scenario: readScenario(id), project, dir: episodeDir(id) }));
    },
    voice: async (id, maxCredits) => void (await say(id, maxCredits)),
    film: async (id) => {
      const voice = project.sound === 'voiced' ? await say(id) : undefined;
      const { file, videoSeconds } = await renderVideo({ id, project, cut: project.sound, timeline: writeTimeline(id, project, voice?.narration), voice });
      return { file, seconds: videoSeconds };
    },
    check: async (id) => ({ failed: (await qa(id, project, project.sound)).checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`) }),
    release: (id) => {
      const out = releaseFile(id);
      mkdirSync(dirname(out), { recursive: true });
      for (const ext of ['srt', 'vtt'] as const) copyFileSync(captionsFile(id, project.sound, ext), out.replace(/mp4$/, ext));
      copyFileSync(outputFile(id, project.sound), out);
      return out;
    },
  };
};
