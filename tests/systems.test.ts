import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('systems'));
const { put, remove } = await import('./workspace');
const { ffmpegHelp, ffmpegLacks, systemProblem } = await import('../core/doctor');
const { pagePath } = await import('../core/cli');
const { assertReplaceable, inUse, readText, remove: removePath, replaceFile, withSlashes } = await import('../core/files');
const { linuxFreePercent } = await import('../core/preflight');
const { lastLines, runProgram } = await import('../core/program');
const { ProjectFileSchema } = await import('../core/project/schema');
const { EvidenceSchema } = await import('../core/study/schema');
const { startApp } = await import('../projects/demo/app/server.mjs');

afterAll(() => remove(root));

describe('the kind of computer', () => {
  it.each<[string, Parameters<typeof systemProblem>[0]]>([
    ['macOS', { platform: 'darwin', arch: 'arm64' }], ['Windows', { platform: 'win32', arch: 'x64' }],
    ['Ubuntu 22.04', { platform: 'linux', arch: 'x64', glibc: '2.35' }], ['Debian on ARM', { platform: 'linux', arch: 'arm64', glibc: '2.41' }],
  ])('%s is fine', (_, computer) => expect(systemProblem(computer)).toBeUndefined());
  it.each<[string, Parameters<typeof systemProblem>[0], RegExp]>([
    ['Windows on ARM', { platform: 'win32', arch: 'arm64' }, /x64 version of Node/], ['Alpine', { platform: 'linux', arch: 'x64' }, /no glibc/],
    ['an old Linux', { platform: 'linux', arch: 'x64', glibc: '2.31' }, /2\.31 is too old/], ['something else', { platform: 'freebsd', arch: 'x64' }, /Windows, macOS and Linux/],
  ])('%s is refused with a way out', (_, computer, why) => expect(systemProblem(computer)).toMatch(why));
  it('reads the memory Linux can really give, not what it calls free', () => {
    expect(linuxFreePercent('MemTotal:       16000000 kB\nMemFree:          300000 kB\nMemAvailable:    8000000 kB\n')).toBe(50);
    expect(linuxFreePercent('')).toBeNull();
  });
});

describe('ffmpeg', () => {
  const [encoders, limiter] = [' V....D libx264              libx264 H.264', '   level             <boolean>    auto level\n   latency           <boolean>    compensate delay'];
  it('has to write H.264 and hold back peaks without moving the sound', () => {
    expect(ffmpegLacks(encoders, limiter)).toBeUndefined();
    expect(ffmpegLacks(' V....D libopenh264', limiter)).toMatch(/libx264/);
    expect(ffmpegLacks(encoders, '   level             <boolean>    auto level')).toMatch(/too old/);
  });
  it('is installed with the command of that system', () =>
    expect((['win32', 'darwin', 'linux', 'aix'] as const).map((p) => /winget|brew|apt|https/.exec(ffmpegHelp(p))![0])).toEqual(['winget', 'brew', 'apt', 'https']));
});

describe('paths written on Windows', () => {
  it('are kept with a slash, so the project opens on every computer', () => {
    expect(withSlashes('episodes\\first-sale\\raw', '\\')).toBe('episodes/first-sale/raw');
    expect(EvidenceSchema.parse({ file: 'src\\orders\\New.tsx', quote: 'New order' }).file).toBe('src/orders/New.tsx');
    const project = ProjectFileSchema.parse({ schemaVersion: 1, id: 'shop', name: 'Shop', repo: '..\\my-app', url: 'http://localhost:3000', labels: { files: ['locales\\en.json'] } });
    expect([project.repo, project.labels!.files]).toEqual(['../my-app', ['locales/en.json']]);
  });
  it('and changed by Git Bash are refused, and the way around it works', () => {
    expect(() => pagePath('C:/Program Files/Git/orders')).toThrow(/without the first slash/);
    expect(['orders', '/orders', '.', 'http://localhost:3000/orders'].map(pagePath)).toEqual(['/orders', '/orders', '/.', 'http://localhost:3000/orders']);
  });
});

describe('a text file written on Windows', () => {
  const file = join(root, 'text.json');
  it.each<[string, Buffer]>([
    ['as it should be', Buffer.from('{"a":"é ع"}')],
    ['with an invisible mark', Buffer.from('\uFEFF{"a":"é ع"}')],
    ['by the older PowerShell', Buffer.from('\uFEFF{"a":"é ع"}', 'utf16le')],
  ])('%s is read the same', (_, bytes) => {
    writeFileSync(file, bytes);
    expect(readText(file)).toBe('{"a":"é ع"}');
  });
});

describe('a file that is open in another program', () => {
  const [film, fresh] = [join(root, 'film.mp4'), join(root, 'film.new.mp4')];
  it('is named, and it is the one being replaced', () => {
    expect(inUse(Object.assign(new Error(), { code: 'EBUSY', path: fresh, dest: film }))).toMatch(/^film\.mp4 cannot be changed\. Close it/);
    expect(inUse(Object.assign(new Error(), { code: 'EPERM', path: film }))).toMatch(/^film\.mp4 /);
    expect(inUse(Object.assign(new Error(), { code: 'ENOENT', path: film }))).toBeUndefined();
  });
  it('is found before the long work starts', () => {
    expect(() => assertReplaceable(film)).not.toThrow();
    writeFileSync(film, 'old');
    expect(() => assertReplaceable(film)).not.toThrow();
    chmodSync(film, 0o444);
    expect(() => assertReplaceable(film)).toThrow(/film\.mp4 cannot be changed/);
    chmodSync(film, 0o644);
    expect(readFileSync(film, 'utf8')).toBe('old');
  });
  // A folder without write permission stands in for a locked file. Windows has no such folders.
  it.skipIf(process.platform === 'win32')('is replaced as soon as the other program lets go', async () => {
    writeFileSync(fresh, 'new');
    chmodSync(root, 0o555);
    setTimeout(() => chmodSync(root, 0o755), 250);
    await replaceFile(fresh, film);
    expect([readFileSync(film, 'utf8'), existsSync(fresh)]).toEqual(['new', false]);
  });
  it('is not waited for when the problem is another one', async () =>
    expect(await replaceFile(join(root, 'nothing'), film).catch((e) => e.code)).toBe('ENOENT'));
  it('is no reason to keep the leftovers of a film', () => {
    removePath(film);
    removePath(film);
    expect(existsSync(film)).toBe(false);
  });
});

describe('a program of yours', () => {
  const node = (script: string, ...args: string[]) => runProgram('node', ['-e', script, ...args], { cwd: root });
  // On Windows npm is a `.cmd` file, like pnpm and most tools that come with an app.
  it('can be npm', async () => expect(await runProgram('npm', ['--version'])).toBeUndefined());
  it('gets its words exactly as they are, and runs where it should', async () => {
    const words = 'say "hi" & echo %PATH% $(whoami) `x` | ünï عربي';
    await node('require("fs").writeFileSync("words.txt", process.argv[1])', words);
    expect(readFileSync(join(root, 'words.txt'), 'utf8')).toBe(words);
  });
  it('finds what it is given in variables, next to its usual ones', async () => {
    await runProgram('node', ['-e', 'require("fs").writeFileSync("env.txt", process.env.STUDIO_OUT + !!process.env.PATH)'], { cwd: root, env: { STUDIO_OUT: "C:\\O'Brien\\a.wav " } });
    expect(readFileSync(join(root, 'env.txt'), 'utf8')).toBe("C:\\O'Brien\\a.wav true");
  });
  it('is quoted when it fails', async () => {
    const err = await node('console.log("one\\ntwo\\nthree"); process.exitCode = 3').catch((e) => e);
    expect([err.message, lastLines(err, 2)]).toEqual(['it ended with code 3', 'two\nthree']);
    expect(lastLines(await node('process.exitCode = 3').catch((e) => e), 2)).toBe('it ended with code 3');
  });
  it('is named when it is not installed', async () => expect(await runProgram('no-such-program', []).catch((e) => e.code)).toBe('ENOENT'));
});

it('the example app serves its pages and its fonts, and nothing outside its folder', async () => {
  put(join(root, 'x.txt'), 'x');
  const app = await startApp();
  const get = async (path: string) => {
    const answer = await fetch(`http://127.0.0.1:${new URL(app.url).port}${path}`);
    return `${answer.status} ${answer.headers.get('content-type')}`;
  };
  expect(await Promise.all(['/', '/style.css', '/fonts/Inter-Latin-Variable.woff2', '/fonts/..%5C..%5Cpackage.json'].map(get)))
    .toEqual(['200 text/html; charset=utf-8', '200 text/css; charset=utf-8', '200 font/woff2', '404 text/plain; charset=utf-8']);
  await app.stop();
});
