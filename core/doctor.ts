import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser } from './browser';
import { HOME } from './files';
import { MIN_DISK_GB, MIN_FREE_MEMORY, freeDiskGb, freeMemoryPercent } from './preflight';
import { describeWay, savedWay } from './speed';

type Row = { name: string; ok: boolean; detail: string };

const SYSTEMS = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' } as Partial<Record<NodeJS.Platform, string>>;
/** The oldest C library that the film renderer runs on. */
const MIN_GLIBC = [2, 35] as const;

/** What stops this kind of computer from recording or rendering, or nothing. */
export const systemProblem = (o: { platform: NodeJS.Platform; arch: string; glibc?: string }): string | undefined => {
  if (!SYSTEMS[o.platform]) return 'The studio runs on Windows, macOS and Linux';
  if (o.platform === 'win32' && o.arch !== 'x64') return 'The film renderer has no version for Windows on ARM. Install the x64 version of Node, or use WSL';
  if (o.platform !== 'linux') return undefined;
  if (!o.glibc) return 'This Linux has no glibc, and the browsers need it. Alpine is one of these. Use Ubuntu or Debian';
  const [major, minor] = o.glibc.split('.').map(Number) as [number, number];
  return major > MIN_GLIBC[0] || (major === MIN_GLIBC[0] && minor >= MIN_GLIBC[1]) ? undefined : `glibc ${o.glibc} is too old for the film renderer. Use Ubuntu 22.04, Debian 12, or newer`;
};

const glibcVersion = (): string | undefined => {
  if (process.platform !== 'linux') return undefined;
  // Without this, Node looks up the name of every open connection first.
  Object.assign(process.report, { excludeNetwork: true });
  return (process.report.getReport() as { header: { glibcVersionRuntime?: string } }).header.glibcVersionRuntime;
};

const FFMPEG_HELP = { darwin: 'brew install ffmpeg', linux: 'sudo apt install ffmpeg', win32: 'winget install Gyan.FFmpeg' } as Partial<Record<NodeJS.Platform, string>>;
export const ffmpegHelp = (platform: NodeJS.Platform = process.platform): string =>
  FFMPEG_HELP[platform] ? `Run: ${FFMPEG_HELP[platform]}, then open a new terminal` : 'See https://ffmpeg.org/download.html';

const ask = (program: string, ...args: string[]): string => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** Some builds of ffmpeg leave out the encoder, and older ones cannot hold back peaks without moving the sound. */
export const ffmpegLacks = (encoders: string, limiter: string): string | undefined => {
  if (!/\blibx264\b/.test(encoders)) return 'this build cannot write H.264, because it has no libx264';
  return /^\s*latency\b/m.test(limiter) ? undefined : 'this version is too old for the sound. Use ffmpeg 6 or newer';
};

const tool = (name: 'ffmpeg' | 'ffprobe'): Row => {
  try {
    const version = ask(name, '-version').split(/\r?\n/)[0]!.replace(/ Copyright.*/, '');
    const lacks = name === 'ffmpeg' ? ffmpegLacks(ask(name, '-hide_banner', '-encoders'), ask(name, '-hide_banner', '-h', 'filter=alimiter')) : undefined;
    return { name, ok: !lacks, detail: lacks ? `${version}: ${lacks}` : version };
  } catch {
    return { name, ok: false, detail: `not installed. ${ffmpegHelp()}` };
  }
};

/** Opened for real: on Linux a browser can be there and still not start. */
const recordingBrowser = async (): Promise<Row> => {
  const name = 'Recording browser';
  try {
    const browser = await launchBrowser();
    const version = browser.version();
    await browser.close();
    return { name, ok: true, detail: `Chromium ${version}` };
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    const libraries = process.platform === 'linux' && !/not installed yet/.test(why);
    return { name, ok: false, detail: libraries ? 'it does not start, usually because system libraries are missing. Run: pnpm exec playwright install-deps chromium' : why.split('\n')[0]! };
  }
};

export const doctorRows = async (): Promise<Row[]> => {
  const disk = freeDiskGb();
  const memory = freeMemoryPercent();
  const way = savedWay();
  const [major, minor] = process.versions.node.split('.').map(Number) as [number, number];
  const nodeOk = major > 22 || (major === 22 && minor >= 18);
  const here = { platform: process.platform, arch: process.arch, glibc: glibcVersion() };
  const problem = systemProblem(here);
  return [
    { name: 'System', ok: !problem, detail: `${SYSTEMS[here.platform] ?? here.platform} ${here.arch}${problem ? `. ${problem}` : ''}` },
    { name: 'Node', ok: nodeOk, detail: `${process.versions.node}${nodeOk ? '' : '. The studio needs 22.18 or newer'}` },
    tool('ffmpeg'),
    tool('ffprobe'),
    await recordingBrowser(),
    { name: '.env', ok: true, detail: existsSync(join(HOME, '.env')) ? 'found' : 'none. Only needed for sign-in or ElevenLabs. Copy .env.example' },
    { name: 'ElevenLabs', ok: true, detail: process.env.ELEVENLABS_API_KEY ? 'a key is set' : 'no key. Films without it: silent, effects, your own recordings, or a voice on this computer' },
    { name: 'Drawing films', ok: true, detail: way ? describeWay(way) : 'measured with the first film on this computer' },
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
