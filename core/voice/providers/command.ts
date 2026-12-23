import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import type { CommandVoice } from '../voices';

const run = promisify(execFile);

/** Runs the program once for one sentence. The words travel as an argument or in a file, never through a shell. */
export const speakWithCommand = async (voice: CommandVoice, text: string, out: string): Promise<void> => {
  mkdirSync(dirname(out), { recursive: true });
  const part = out.replace(/(\.[^.]+)$/, '.part$1');
  const textFile = `${out}.txt`;
  writeFileSync(textFile, text);
  const fill = (arg: string) => arg.replaceAll('{textFile}', textFile).replaceAll('{out}', part).replaceAll('{text}', () => text);
  const [program, ...args] = voice.run.map((a, i) => (i === 0 ? a : fill(a)));
  try {
    await run(program!, args, { maxBuffer: 16 * 1024 * 1024 }).catch((err: { code?: string; stderr?: string; message: string }) => {
      throw new Error(err.code === 'ENOENT' ? `The voice ${voice.id} needs a program called ${program}, and it is not installed` : `${program} failed: ${(err.stderr || err.message).trim().split('\n').at(-1)}`);
    });
    if (!existsSync(part) || statSync(part).size === 0) throw new Error(`${program} finished without writing any sound to {out}`);
    renameSync(part, out);
  } finally {
    rmSync(textFile, { force: true });
  }
};
