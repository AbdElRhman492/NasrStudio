import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT, episodeDir, fileHash, inputsHash, outputFile, readEvents, readScenario, scenarioFile, type Cut } from '../files';
import { pickLabels } from '../labels';
import { loadLabels, type Project } from '../project/load';
import { plainText, resolveText, scenarioKeys, type Dictionary, type Scenario } from '../schema';
import { hashOf } from '../voice/hash';
import { episodeLines, importedFiles, writtenLines } from '../voice/narration';
import { takeFile, type Line } from '../voice/takes';
import { IMPORT, readVoice } from '../voice/voices';
import { readProgress, type Progress } from './progress';

/** In order. The voice comes after the recording, so no money is spent on steps that were never proven on the screen. */
export const STAGES = {
  script: 'Script', rehearsal: 'Rehearsal', storyboard: 'Storyboard', scriptApproval: 'Your approval of the storyboard', recording: 'Recording', voice: 'Voice',
  film: 'Film', checks: 'Checks', filmApproval: 'Your approval of the film', release: 'Finished file',
} as const;
export type Stage = keyof typeof STAGES;
/** A person passes these two, and nobody else. */
export const PERSON_STAGES: readonly Stage[] = ['scriptApproval', 'filmApproval'];

export const stagesFor = (p: Pick<Project, 'sound' | 'approvals'>): Stage[] =>
  (Object.keys(STAGES) as Stage[]).filter((s) => (p.approvals || !PERSON_STAGES.includes(s)) && (p.sound === 'voiced' || s !== 'voice'));

export type ScriptLine = { scene: string; shown: string; said?: string };
export type EpisodeState = {
  id: string; cut: Cut; progress: Progress; stages: Stage[];
  done: Partial<Record<Stage, boolean>>;
  /** The first stage that is still open, or `null` when the episode is finished. */
  next: Stage | null;
  title?: string;
  script?: ScriptLine[];
  scriptHash?: string;
  /** Sentences without sound yet. */
  missing: Line[];
  paidVoice: boolean;
  /** Why the script is not ready, when it is not. */
  scriptProblem?: string;
};

/** Everything a rehearsal can prove. Changing the camera does not need a new one. */
export const rehearsalHash = (s: Scenario): string =>
  hashOf({ ...s, $schema: undefined, steps: s.steps.map(({ camera: _c, effects: _e, minHoldMs: _h, phrase: _p, ...rest }) => rest) });

/** Everything that can be seen in the storyboard. How long a step stays, and which words it waits for, only shows once the film moves. */
export const storyboardHash = (s: Scenario, p: Pick<Project, 'look' | 'direction'>): string =>
  hashOf({ script: { ...s, $schema: undefined, steps: s.steps.map(({ minHoldMs: _h, phrase: _p, ...rest }) => rest) }, look: p.look, dir: p.direction });

/** Only what changes the recording. New words or a new zoom do not need a new take. */
export const stepsHash = (s: Scenario): string =>
  hashOf({
    startPath: s.startPath, values: s.values, as: s.as, viewport: s.viewport, proof: { ...s.proof, caption: undefined },
    steps: s.steps.map(({ caption: _c, narration: _n, chapter: _ch, callout: _t, camera: _z, effects: _e, minHoldMs: _h, joins: _j, phrase: _p, ...did }) => did),
  });

export const releaseDir = (id: string) => join(ROOT, 'releases', id);
export const releaseFile = (id: string) => join(releaseDir(id), `${id}.mp4`);

const hasRecording = (id: string, scenario: Scenario, progress: Progress): boolean => {
  const dir = episodeDir(id);
  if (progress.recording?.steps !== stepsHash(scenario) || !existsSync(join(dir, 'raw/screen.mp4')) || !existsSync(join(dir, 'events.json'))) return false;
  const doc = readEvents(id);
  return doc.source === 'capture' && doc.events.some((e) => e.type === 'proof' && e.passed);
};

type Words = { script: ScriptLine[]; scriptHash: string; missing: Line[]; soundKey: unknown; paidVoice: boolean };

/** Everything a person reads before saying yes: what is on the screen and what is said, with the real button names. */
const readWords = (id: string, p: Project, scenario: Scenario, labels: Dictionary): Words => {
  const written = writtenLines(scenario, p.look.strings.done).map((l) => ({ scene: l.sceneId, shown: plainText(resolveText(l.written, labels)) }));
  const captions = Object.fromEntries(scenario.steps.filter((s) => s.caption).map((s) => [s.id, plainText(resolveText(s.caption!, labels))]));
  const extra = [scenario.next, ...scenario.steps.flatMap((s) => [s.callout, s.chapter])].map((x) => x && resolveText(x, labels));
  if (p.sound !== 'voiced') {
    const script = written.map((l) => ({ scene: l.scene, shown: captions[l.scene] ?? l.shown }));
    return { script, scriptHash: hashOf({ script, extra }), missing: [], soundKey: p.sound, paidVoice: false };
  }
  if (!p.voice) throw new Error('project.json asks for voiced films and has no `voice`. Prompt 09 sets one up: prompts/09-voice.md');
  const lines = episodeLines(p, scenario, labels);
  const said = Object.fromEntries(lines.map((l) => [l.id, l.text]));
  const script = written.map((l) => ({ scene: l.scene, shown: captions[l.scene] ?? l.shown, said: said[l.scene]! }));
  const base = { script, scriptHash: hashOf({ script, extra, voice: p.voice }) };
  if (p.voice === IMPORT) {
    const files = (() => { try { return importedFiles(id, lines.map((l) => l.id)); } catch { return null; } })();
    return { ...base, missing: files ? [] : lines, soundKey: files && Object.values(files).map(fileHash), paidVoice: false };
  }
  const voice = readVoice(p, p.voice);
  const takes = lines.map((l) => takeFile(p, voice, l.text));
  return { ...base, missing: lines.filter((_, i) => !existsSync(takes[i]!)), soundKey: { takes: takes.map((t) => basename(t)), tempo: voice.tempo }, paidVoice: voice.provider === 'elevenlabs' };
};

const filmInputs = (id: string, p: Project, words: Words): string => hashOf({ inputs: inputsHash(id), sound: words.soundKey, look: p.look, dir: p.direction });
/** A fingerprint of everything the film is made from: script, recording, sound, and the look. */
export const filmInputsOf = (id: string, p: Project): string => filmInputs(id, p, readWords(id, p, readScenario(id), readEvents(id).labels));

/**
 * Read from the files themselves, and nothing is changed. No stage counts as finished when something before it has changed,
 * so the work can stop at any moment and go on from the same place.
 */
export const readEpisode = async (id: string, p: Project): Promise<EpisodeState> => {
  const progress = readProgress(id);
  const stages = stagesFor(p);
  const done: Partial<Record<Stage, boolean>> = {};
  const state = (more: Partial<EpisodeState> = {}): EpisodeState => ({ id, cut: p.sound, progress, stages, done, next: stages.find((s) => !done[s]) ?? null, missing: [], paidVoice: false, ...more });
  if (!existsSync(scenarioFile(id))) return state({ scriptProblem: 'not written yet' });

  let scenario: Scenario;
  let recorded: boolean;
  let words: Words;
  try {
    scenario = readScenario(id);
    recorded = hasRecording(id, scenario, progress);
    words = readWords(id, p, scenario, recorded ? readEvents(id).labels : pickLabels(await loadLabels(p), scenarioKeys(scenario), scenario.values));
  } catch (err) {
    return state({ scriptProblem: err instanceof Error ? err.message : String(err) });
  }

  // Each stage needs the one before it, whichever stages this project has.
  let open = true;
  const mark = (stage: Stage, finished: () => boolean) => {
    if (!stages.includes(stage)) return;
    open &&= finished();
    done[stage] = open;
  };
  const video = outputFile(id, p.sound);
  const made = existsSync(video) ? fileHash(video) : null;
  const pictures = storyboardHash(scenario, p);
  /** The film was made from exactly this script, recording and look, so its pictures have nothing left to say. */
  const filmed = recorded && progress.film?.inputs === filmInputs(id, p, words);
  mark('script', () => true);
  mark('rehearsal', () => progress.rehearsal?.script === rehearsalHash(scenario));
  // The pictures are not kept in git, so on another computer they are drawn again before anybody is asked about them.
  const drawn = progress.storyboard !== undefined && existsSync(join(ROOT, progress.storyboard.sheet));
  mark('storyboard', () => filmed || (drawn && progress.storyboard?.script === pictures && progress.storyboard.rehearsal === progress.rehearsal?.at));
  mark('scriptApproval', () => {
    const yes = progress.scriptApproval;
    // Films from before there were storyboards were approved by their words alone, and stay approved.
    return yes?.script === words.scriptHash && (yes.storyboard === pictures || (filmed && yes.storyboard === undefined));
  });
  mark('recording', () => recorded);
  mark('voice', () => words.missing.length === 0);
  mark('film', () => made !== null && progress.film?.video === made && progress.film.inputs === filmInputs(id, p, words));
  mark('checks', () => progress.checks?.video === made && progress.checks!.failed.length === 0);
  mark('filmApproval', () => progress.filmApproval?.video === made);
  mark('release', () => progress.release?.video === made && existsSync(releaseFile(id)) && fileHash(releaseFile(id)) === made);
  return state({ title: scenario.title, script: words.script, scriptHash: words.scriptHash, missing: words.missing, paidVoice: words.paidVoice });
};
