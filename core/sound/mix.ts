import type { Timeline } from '../schema';
import { makeBed } from './bed';
import { soundCues, type Cue } from './cues';
import type { SoundBank, SoundKind } from './effects';
import { SAMPLES_PER_FRAME, dbToGain, samples, type Pcm, type Stereo } from './pcm';

/** The level of speech before the final adjustment. The effects sit clearly below it. */
export const VOICE_LUFS = -20;
const PEAK_DB: Record<SoundKind, number> = { click: -22, typing: -32, transition: -28, success: -23, highlight: -31, focus: -21, chapter: -28 };
/** An effect drops further while someone is speaking. */
const UNDER_VOICE_DB = -5;
/** No hand types every letter with the same force. */
const KEY_TOUCH_DB = [0, -2.5, -1, -3.5, -0.5, -2] as const;

export type Voice = { from: number; pcm: Pcm };

const underVoice = (at: number, length: number, voices: { start: number; end: number }[]) => voices.some((v) => at < v.end && at + length > v.start);

/** Everything is placed by the sample: frame x 1600. Speech in the middle, effects from their place on the screen, the background under them. */
export const mixTimeline = (t: Timeline, bank: SoundBank, voices: Voice[], bed: Stereo = makeBed(t)): { mix: Stereo; cues: Cue[] } => {
  const length = t.durationInFrames * SAMPLES_PER_FRAME;
  const mix: Stereo = { left: bed.left.slice(0, length), right: bed.right.slice(0, length) };
  const add = (out: Pcm, pcm: Pcm, at: number, gain: number) => {
    const n = Math.min(pcm.length, length - at);
    for (let i = 0; i < n; i += 1) out[at + i]! += pcm[i]! * gain;
  };
  const spoken = voices.map((v) => ({ start: v.from * SAMPLES_PER_FRAME, end: v.from * SAMPLES_PER_FRAME + v.pcm.length }));
  voices.forEach((v, i) => { add(mix.left, v.pcm, spoken[i]!.start, 1); add(mix.right, v.pcm, spoken[i]!.start, 1); });

  const cues = soundCues(t);
  const played = new Map<SoundKind, number>();
  for (const cue of cues) {
    const variants = bank[cue.kind];
    const n = played.get(cue.kind) ?? 0;
    played.set(cue.kind, n + 1);
    // Steps of 3 over 7 keys visit all of them without the same one twice in a row.
    const sound = variants[(n * 3) % variants.length]!;
    const at = cue.frame * SAMPLES_PER_FRAME;
    const db = PEAK_DB[cue.kind] + (cue.kind === 'typing' ? KEY_TOUCH_DB[n % KEY_TOUCH_DB.length]! : 0)
      + (underVoice(at, Math.min(sound.left.length, samples(200)), spoken) ? UNDER_VOICE_DB : 0);
    add(mix.left, sound.left, at, dbToGain(db) * Math.min(1, 1 - cue.pan));
    add(mix.right, sound.right, at, dbToGain(db) * Math.min(1, 1 + cue.pan));
  }
  return { mix, cues };
};
