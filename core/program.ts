import spawn from 'cross-spawn';

export type ProgramError = Error & { code?: string; output: string };

/** An error message is at the end of what a program prints. The rest is not kept. */
const KEEP = 20_000;

/**
 * Runs one of your own programs and waits for it. Windows keeps pnpm, npm and many others as `.cmd` files, and Node does not start those.
 * cross-spawn does, on every system, and it keeps quotes and symbols in the arguments safe.
 */
export const runProgram = (program: string, args: string[], cwd?: string): Promise<void> =>
  new Promise((done, fail) => {
    let output = '';
    const child = spawn(program, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const keep = (chunk: Buffer) => { output = (output + chunk.toString('utf8')).slice(-KEEP); };
    child.stdout!.on('data', keep);
    child.stderr!.on('data', keep);
    child.on('error', (err: NodeJS.ErrnoException) => fail(Object.assign(err, { output })));
    child.on('close', (code, signal) => (code === 0 ? done() : fail(Object.assign(new Error(`it ended with ${signal ?? `code ${code}`}`), { output }))));
  });

/** What a failed program said last, or how it ended when it said nothing. */
export const lastLines = (err: ProgramError, count: number): string => (err.output.trim() || err.message).split(/\r?\n/).slice(-count).join('\n');
