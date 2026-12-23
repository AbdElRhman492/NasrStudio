import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { browserPath } from './browser';
import { HOME } from './files';
import { MIN_DISK_GB, MIN_FREE_MEMORY, freeDiskGb, freeMemoryPercent } from './preflight';

type Row = { name: string; ok: boolean; detail: string };

const FFMPEG_HELP = { darwin: 'brew install ffmpeg', linux: 'sudo apt install ffmpeg', win32: 'use WSL, then: sudo apt install ffmpeg' } as Partial<Record<NodeJS.Platform, string>>;

const tool = (cmd: string): Row => {
  try {
    const first = execFileSync(cmd, ['-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')[0]!;
    return { name: cmd, ok: true, detail: first.replace(/ Copyright.*/, '') };
  } catch {
    return { name: cmd, ok: false, detail: `not installed. ${FFMPEG_HELP[process.platform] ?? 'See https://ffmpeg.org/download.html'}` };
  }
};

export const doctorRows = async (): Promise<Row[]> => {
  const disk = freeDiskGb();
  const memory = freeMemoryPercent();
  const browser = await browserPath().catch(() => '');
  const [major, minor] = process.versions.node.split('.').map(Number) as [number, number];
  return [
    { name: 'Node', ok: major > 22 || (major === 22 && minor >= 18), detail: `${process.versions.node}${major < 22 ? '. The studio needs 22.18 or newer' : ''}` },
    tool('ffmpeg'),
    tool('ffprobe'),
    { name: 'Recording browser', ok: existsSync(browser), detail: existsSync(browser) ? 'installed' : 'not installed. Run: pnpm studio setup' },
    { name: '.env', ok: true, detail: existsSync(join(HOME, '.env')) ? 'found' : 'none. Only needed for sign-in or ElevenLabs. Copy .env.example' },
    { name: 'ElevenLabs', ok: true, detail: process.env.ELEVENLABS_API_KEY ? 'a key is set' : 'no key. Films without it: silent, effects, your own recordings, or a voice on this computer' },
    { name: 'Disk', ok: disk >= MIN_DISK_GB, detail: `${disk.toFixed(1)}GB free` },
    { name: 'Memory', ok: memory === null || memory >= MIN_FREE_MEMORY, detail: memory === null ? 'not measured on this system' : `${memory}% free` },
  ];
};

export const doctor = async (): Promise<void> => {
  const rows = await doctorRows();
  rows.forEach((r) => console.log(`${r.ok ? '✓' : '✗'} ${r.name}: ${r.detail}`));
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
  else console.log('\nReady.');
};

/** Downloads the two browsers the studio works with: one to record the app, one to draw the film. */
export const setup = async (): Promise<void> => {
  const path = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(HOME, '.browsers');
  console.log('Installing the recording browser...');
  const done = spawnSync(process.execPath, [join(HOME, 'node_modules/playwright/cli.js'), 'install', 'chromium'], { stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path } });
  if (done.status !== 0) throw new Error('The recording browser could not be installed. The reason is above');
  console.log('Checking the drawing browser...');
  const { ensureBrowser } = await import('@remotion/renderer');
  await ensureBrowser();
  console.log('');
  await doctor();
};
