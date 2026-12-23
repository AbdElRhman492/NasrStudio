import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('flow'));
const { edit, put, remove } = await import('./workspace');
const { LABELS, rawEvents, rawScenario } = await import('./fixtures');
const { outputFile } = await import('../core/files');
const { updateBoard, BOARD } = await import('../core/flow/board');
const { readProgress } = await import('../core/flow/progress');
const { approve, redo, runEpisode } = await import('../core/flow/run');
const { readEpisode } = await import('../core/flow/stages');
const { loadProject } = await import('../core/project/load');
const { episodeLines } = await import('../core/voice/narration');
const { readScenario } = await import('../core/files');
const { takeFile } = await import('../core/voice/takes');
const { readVoice } = await import('../core/voice/voices');
type Work = import('../core/flow/run').Work;

const ID = 'sample';
const dir = join(root, 'episodes', ID);
const owner = { by: 'Sam', words: 'Looks right to me' };

/** Leaves the files each real stage would leave, and writes down what was done in order. */
const studio = async (o: { failed?: string[][] } = {}) => {
  const project = await loadProject('p');
  const did: string[] = [];
  const work: Work = {
    rehearse: async () => { did.push('rehearse'); return { pictures: [] }; },
    cost: async () => 321,
    record: async () => {
      did.push('record');
      put(join(dir, 'raw/screen.mp4'), 'screen');
      put(join(dir, 'events.json'), rawEvents());
    },
    voice: async (id, maxCredits) => {
      const voice = readVoice(project, 'anna');
      const missing = episodeLines(project, readScenario(id), LABELS).map((l) => takeFile(project, voice, l.text)).filter((f) => !existsSync(f));
      did.push(`voice ${missing.length} up to ${maxCredits}`);
      missing.forEach((f) => put(f, 'sound'));
    },
    film: async (id) => {
      did.push('film');
      put(outputFile(id, project.sound), `film ${did.length} ${Math.random()}`);
      return { file: outputFile(id, project.sound), seconds: 60 };
    },
    check: async () => { did.push('check'); return { failed: o.failed?.shift() ?? [] }; },
    release: (id) => {
      did.push('release');
      const out = join(root, 'releases', id, `${id}.mp4`);
      mkdirSync(dirname(out), { recursive: true });
      cpSync(outputFile(id, project.sound), out);
      return out;
    },
  };
  return { did, run: { id: ID, project, work } };
};
const settings = (patch: object) => edit(join(root, 'projects/p/project.json'), (p) => Object.assign(p, patch));
const script = (change: (s: any) => void) => edit(join(dir, 'scenario.json'), change);

beforeEach(() => {
  for (const d of ['projects', 'episodes', 'releases', 'status']) remove(join(root, d));
  put(join(root, 'app/en.json'), LABELS);
  put(join(root, 'projects/p/project.json'), { schemaVersion: 1, id: 'p', name: 'Sample', repo: 'app', url: 'http://localhost:3000', labels: { files: ['en.json'] }, sound: 'voiced', voice: 'anna' });
  put(join(root, 'projects/p/theme.json'), { accent: '#3B5BDB' });
  put(join(root, 'projects/p/voice/anna.json'), { schemaVersion: 1, id: 'anna', name: 'Anna', provider: 'elevenlabs', voiceId: 'abcdefghij0123456789' });
  put(join(dir, 'scenario.json'), rawScenario());
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterAll(() => remove(root));

it('proves the steps, then stops at the script with its words and its price, before anything is filmed or paid for', async () => {
  const { run, did } = await studio();
  const state = await runEpisode(run);
  expect(state.next).toBe('scriptApproval');
  expect(did).toEqual(['rehearse']);
  expect(state.progress.cost!.credits).toBe(321);
  expect(state.script!.find((l) => l.scene === 'open')).toEqual({ scene: 'open', shown: 'Press New item', said: 'Press New item' });
});

it('goes from the approved script to the finished file, and stops once for a person to watch it', async () => {
  const { run, did } = await studio();
  await runEpisode(run);
  await approve({ ...run, maxCredits: 400 }, 'script', owner);
  expect((await runEpisode(run)).next).toBe('filmApproval');
  await approve(run, 'film', owner);
  expect((await runEpisode(run)).next).toBeNull();
  await runEpisode(run);
  expect(did).toEqual(['rehearse', 'record', 'voice 7 up to 400', 'film', 'check', 'release']);
});

it('runs straight through without a voice and without approvals', async () => {
  settings({ sound: 'silent', approvals: false });
  const { run, did } = await studio();
  const state = await runEpisode(run);
  expect([state.next, state.stages]).toEqual([null, ['script', 'rehearsal', 'recording', 'film', 'checks', 'release']]);
  expect(did).toEqual(['rehearse', 'record', 'film', 'check', 'release']);
});

it('goes on from the stage that broke, and pays for nothing twice', async () => {
  const { run, did } = await studio();
  await runEpisode(run);
  await approve({ ...run, maxCredits: 400 }, 'script', owner);
  await expect(runEpisode({ ...run, work: { ...run.work, film: () => Promise.reject(new Error('Out of memory')) } })).rejects.toThrow('Out of memory');
  expect(readProgress(ID).stopped).toMatchObject({ stage: 'film', reason: 'Out of memory' });
  await runEpisode(run);
  expect(did).toEqual(['rehearse', 'record', 'voice 7 up to 400', 'film', 'check']);
  expect(readProgress(ID).stopped).toBeUndefined();
});

it.each<[string, (s: any) => void, string[]]>([
  ['the camera changes', (s) => { s.steps[0].camera.zoom = 1.2; }, ['film', 'check']],
  ['a step takes longer', (s) => { s.steps[0].minHoldMs = 900; }, ['film', 'check']],
  ['a step does something else', (s) => { s.steps[1].value = 'y'; }, ['rehearse', 'record', 'film', 'check']],
])('does again only what is needed when %s', async (_, change, expected) => {
  const { run, did } = await studio();
  await runEpisode(run);
  await approve({ ...run, maxCredits: 400 }, 'script', owner);
  await runEpisode(run);
  did.length = 0;
  script(change);
  await runEpisode(run);
  expect(did).toEqual(expected);
});

it('asks again when a word changes, and then pays for that sentence only', async () => {
  const { run, did } = await studio();
  await runEpisode(run);
  await approve({ ...run, maxCredits: 400 }, 'script', owner);
  await runEpisode(run);
  did.length = 0;
  script((s) => { s.steps[1].caption = 'Write the name here'; });
  expect((await runEpisode(run)).next).toBe('scriptApproval');
  await approve({ ...run, maxCredits: 50 }, 'script', owner);
  await runEpisode(run);
  expect(did).toEqual(['rehearse', 'voice 1 up to 50', 'film', 'check']);
});

it('never shows a person a film that failed its checks', async () => {
  settings({ sound: 'silent' });
  const { run } = await studio({ failed: [['Loudness (too quiet)']] });
  await runEpisode(run);
  await approve(run, 'script', owner);
  await expect(runEpisode(run)).rejects.toThrow('Loudness (too quiet)');
  await expect(approve(run, 'film', owner)).rejects.toThrow(/is at: Checks/);
});

it('drops the approval of a film that was made again, or that got a new look', async () => {
  settings({ sound: 'silent' });
  const { run, did } = await studio();
  await runEpisode(run);
  await approve(run, 'script', owner);
  await runEpisode(run);
  await approve(run, 'film', owner);
  await runEpisode(run);
  redo(ID, 'film');
  did.length = 0;
  expect((await runEpisode(run)).next).toBe('filmApproval');
  expect(did).toEqual(['film', 'check']);
  edit(join(root, 'projects/p/theme.json'), (t) => { t.accent = '#1F6F4A'; });
  expect((await readEpisode(ID, await loadProject('p'))).next).toBe('film');
});

it('refuses an approval signed by a program, or paid speech without a limit', async () => {
  const { run } = await studio();
  await runEpisode(run);
  for (const by of ['Claude', 'the AI agent', 'GPT 5']) await expect(approve({ ...run, maxCredits: 400 }, 'script', { by, words: 'ok' })).rejects.toThrow(/A person has to approve/);
  await expect(approve(run, 'script', owner)).rejects.toThrow(/--spend/);
  expect(readProgress(ID).scriptApproval).toBeUndefined();
});

it('shows it all on one page, with the command that says yes', async () => {
  const { run } = await studio();
  script((s) => { s.title = 'Is <b>this</b> safe?'; });
  await runEpisode(run);
  await updateBoard();
  const page = readFileSync(BOARD, 'utf8');
  expect(page).toContain('pnpm studio approve sample script --spend 321');
  expect(page).toContain('Is &#60;b&#62;this&#60;/b&#62; safe?');
  expect(page).not.toMatch(/https?:\/\//);
});
