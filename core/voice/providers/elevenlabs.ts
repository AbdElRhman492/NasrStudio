import type { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import type { CloudVoice } from '../voices';

export type Connect = () => Promise<ElevenLabsClient>;

/** The library reads the key from the environment by itself. Nothing here reads it or prints it. */
export const connect: Connect = async () => {
  if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY is empty. Put your key in .env, next to package.json');
  const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
  return new ElevenLabsClient();
};

export type Account = { left: number; limit: number; creditsPerChar: number };

/** Read only, and free. It stops if the voice or the model is not the one that was agreed on. */
export const readAccount = async (client: ElevenLabsClient, voice: CloudVoice): Promise<Account> => {
  const [subscription, found, models] = await Promise.all([client.user.subscription.get(), client.voices.get(voice.voiceId), client.models.list()]);
  if (found.name !== voice.name) throw new Error(`Voice ${voice.voiceId} is called "${found.name}" in your account, and the voice file says "${voice.name}"`);
  const model = models.find((m) => m.modelId === voice.model);
  if (!model?.canDoTextToSpeech) throw new Error(`Your ElevenLabs account has no speech model called ${voice.model}`);
  if (!model.languages?.some((l) => l.languageId === voice.language)) throw new Error(`${voice.model} does not speak "${voice.language}"`);
  const { characterLimit: limit, characterCount: used } = subscription;
  return { left: limit - used, limit, creditsPerChar: model.modelRates?.characterCostMultiplier ?? 1 };
};

export type VoiceRow = { voiceId: string; name: string; about: string; preview?: string };

/** The voices already in the account. Read only, and free. */
export const listCloudVoices = async (open: Connect = connect): Promise<VoiceRow[]> => {
  const { voices } = await (await open()).voices.getAll();
  return voices.map((v) => ({
    voiceId: v.voiceId, name: v.name ?? '(no name)', about: Object.values(v.labels ?? {}).filter(Boolean).join(', '), ...(v.previewUrl ? { preview: v.previewUrl } : {}),
  }));
};
