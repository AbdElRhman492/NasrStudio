import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { remove, replaceFile } from '../../files';
import { lastLines, runProgram, type ProgramError } from '../../program';
import type { CommandVoice } from '../voices';

/** Runs the program once for one sentence. The words travel as an argument or in a file, never through a shell. */
export const speakWithCommand = async (voice: CommandVoice, text: string, out: string): Promise<void> => {
  mkdirSync(dirname(out), { recursive: true });
  const part = out.replace(/(\.[^.]+)$/, '.part$1');
  const textFile = `${out}.txt`;
  writeFileSync(textFile, text);
  const fill = (arg: string) => arg.replaceAll('{textFile}', () => textFile).replaceAll('{out}', () => part).replaceAll('{text}', () => text);
  const [program, ...args] = voice.run.map((a, i) => (i === 0 ? a : fill(a)));
  try {
    await runProgram(program!, args, { env: { STUDIO_TEXT_FILE: textFile, STUDIO_OUT: part } }).catch((err: ProgramError) => {
      throw new Error(err.code === 'ENOENT' ? `The voice ${voice.id} needs a program called ${program}, and it is not installed` : `${program} failed: ${lastLines(err, 1)}`);
    });
    if (!existsSync(part) || statSync(part).size === 0) throw new Error(`${program} finished without writing any sound to {out}`);
    await replaceFile(part, out);
  } finally {
    remove(textFile);
  }
};
