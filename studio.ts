import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
import { runCli } from './core/cli';
import { ROOT, inUse, readText } from './core/files';

const envFile = join(ROOT, '.env');
// What is already set in the terminal wins.
if (existsSync(envFile)) for (const [name, value] of Object.entries(parseEnv(readText(envFile)))) process.env[name] ??= value;

const fail = (err: unknown) => {
  console.error(`\nStopped: ${err instanceof Error ? (inUse(err) ?? err.message) : String(err)}`);
  process.exit(1);
};

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      silent: { type: 'boolean', default: false },
      effects: { type: 'boolean', default: false },
      voiced: { type: 'boolean', default: false },
      project: { type: 'string', short: 'p' },
      voice: { type: 'string' },
      spend: { type: 'string' },
      by: { type: 'string' },
      words: { type: 'string' },
      redo: { type: 'string' },
      repo: { type: 'string' },
      url: { type: 'string' },
      name: { type: 'string' },
      language: { type: 'string' },
      as: { type: 'string' },
      open: { type: 'string', multiple: true },
    },
  });
  runCli({ command: positionals[0], args: positionals.slice(1), flags: values }).catch(fail);
} catch (err) {
  fail(err);
}
