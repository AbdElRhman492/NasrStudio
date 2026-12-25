import { fileHash, readScenario } from '../files';
import type { Project } from '../project/load';
import { readProgress, saveProgress, type Progress } from './progress';
import { PERSON_STAGES, STAGES, filmInputsOf, readEpisode, rehearsalHash, stepsHash, storyboardHash, type EpisodeState, type Stage } from './stages';

/** The work itself. The tests replace it, so they never record, render, or spend anything. */
export type Work = {
  rehearse: (id: string) => Promise<{ pictures: string[]; revision?: string }>;
  /** Draws the pictures and returns the sheet. */
  storyboard: (id: string) => Promise<string>;
  /** The most credits the missing sentences can cost. Read only. */
  cost: (id: string) => Promise<number>;
  record: (id: string) => Promise<void>;
  voice: (id: string, maxCredits: number | undefined) => Promise<void>;
  film: (id: string) => Promise<{ file: string; seconds: number }>;
  check: (id: string) => Promise<{ failed: string[] }>;
  /** Returns the file it put in `releases/`. */
  release: (id: string) => string;
};

export type Run = { id: string; project: Project; work: Work; maxCredits?: number; onChange?: () => Promise<void> };

const now = () => new Date().toISOString();

const doStage = async (stage: Stage, { id, project, work, maxCredits }: Run, state: EpisodeState): Promise<Partial<Progress>> => {
  switch (stage) {
    case 'rehearsal':
      return { rehearsal: { script: rehearsalHash(readScenario(id)), ...(await work.rehearse(id)), at: now() } };
    case 'storyboard': {
      const sheet = await work.storyboard(id);
      // Read after the work, because it may have needed a new rehearsal.
      return { storyboard: { script: storyboardHash(readScenario(id), project), rehearsal: readProgress(id).rehearsal!.at, sheet, at: now() } };
    }
    case 'recording':
      await work.record(id);
      return { recording: { steps: stepsHash(readScenario(id)), at: now() } };
    case 'voice':
      await work.voice(id, maxCredits ?? state.progress.scriptApproval?.maxCredits);
      return {};
    case 'film': {
      const { file, seconds } = await work.film(id);
      return { film: { inputs: filmInputsOf(id, project), video: fileHash(file), seconds, at: now() } };
    }
    case 'checks': {
      const { failed } = await work.check(id);
      const checks = { video: state.progress.film!.video, failed, at: now() };
      if (failed.length === 0) return { checks };
      saveProgress(id, { checks });
      throw new Error(`These checks failed: ${failed.join('; ')}`);
    }
    case 'release':
      return { release: { video: fileHash(work.release(id)), at: now() } };
    default:
      throw new Error(`${STAGES[stage]} is not something the studio does by itself`);
  }
};

/** The price is asked for once per version of the script, and shown beside it before anyone says yes. */
const priceScript = async ({ id, work }: Run, state: EpisodeState): Promise<void> => {
  if (state.next !== 'scriptApproval' || !state.paidVoice || state.progress.cost?.script === state.scriptHash) return;
  const credits = state.missing.length === 0 ? 0 : await work.cost(id);
  saveProgress(id, { cost: { script: state.scriptHash!, credits } });
};

/**
 * Takes an episode from wherever it stopped until it is finished or needs a person.
 * When a stage fails its reason is written down, and everything finished before it stays.
 */
export const runEpisode = async (run: Run): Promise<EpisodeState> => {
  const { id, project, onChange = async () => undefined } = run;
  for (;;) {
    const state = await readEpisode(id, project);
    const stage = state.next;
    if (stage === null || stage === 'script') {
      await onChange();
      return state;
    }
    if (PERSON_STAGES.includes(stage)) {
      await priceScript(run, state);
      await onChange();
      return readEpisode(id, project);
    }
    try {
      console.log(`${STAGES[stage]}...`);
      const result = await doStage(stage, run, state);
      saveProgress(id, { ...result, stopped: undefined });
      if ((await readEpisode(id, project)).next === stage) throw new Error(`${STAGES[stage]} ran to the end, and its files still look unfinished`);
    } catch (err) {
      saveProgress(id, { stopped: { stage, reason: err instanceof Error ? err.message : String(err), at: now() } });
      await onChange();
      throw err;
    }
  }
};

/** The pictures by themselves, at any time. It never goes on to the recording, whatever the project says about approvals. */
export const makeStoryboard = async (run: Run): Promise<string> => {
  const { id, project, onChange } = run;
  const state = await readEpisode(id, project);
  if (state.scriptProblem) throw new Error(`The script is not ready: ${state.scriptProblem}`);
  if (!state.done.rehearsal) saveProgress(id, await doStage('rehearsal', run, state));
  const { storyboard } = saveProgress(id, await doStage('storyboard', run, state));
  await onChange?.();
  return storyboard!.sheet;
};

export type Approval = { by: string; words: string };

/** Written after a person said yes, in their own words, and tied to the exact version they saw. */
export const approve = async (run: Run, what: 'script' | 'film', approval: Approval): Promise<EpisodeState> => {
  const { id, project, maxCredits } = run;
  const state = await readEpisode(id, project);
  const wanted: Stage = what === 'script' ? 'scriptApproval' : 'filmApproval';
  if (state.next !== wanted) throw new Error(`${id} is at: ${state.next ? STAGES[state.next] : 'finished'}. There is no ${what} to approve right now`);
  const signed = { ...approval, at: now() };
  if (what === 'film') saveProgress(id, { filmApproval: { video: state.progress.film!.video, ...signed } });
  else {
    if (state.paidVoice && state.missing.length > 0 && maxCredits === undefined) throw new Error('This script needs paid speech. Write the limit that was agreed on: --spend <credits>');
    saveProgress(id, { scriptApproval: { script: state.scriptHash!, storyboard: storyboardHash(readScenario(id), project), maxCredits: maxCredits ?? 0, ...signed } });
  }
  await run.onChange?.();
  return readEpisode(id, project);
};

/** A new rehearsal, take or render of the same script. Speech has no redo here, because it may be paid for. */
export const REDO = ['rehearsal', 'recording', 'film'] as const;
export const redo = (id: string, stage: (typeof REDO)[number]): void => {
  if (!readProgress(id)[stage]) throw new Error(`There is no ${stage} to do again yet`);
  saveProgress(id, { [stage]: undefined });
};
