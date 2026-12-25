import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('capture'));
const { put, remove } = await import('./workspace');
const { capture, lookAt, rehearse } = await import('../core/capture/capture');
const { concatList, outputSize } = await import('../core/capture/recorder');
const { pathMatches } = await import('../core/capture/steps');
const { sameValue } = await import('../core/capture/page-tools');
const { holds } = await import('../core/capture/proof');
const { loadProject } = await import('../core/project/load');
const { EventsSchema, ScenarioSchema, isAction } = await import('../core/schema');
const { containsPoint } = await import('../core/video/lib/geometry');
const { framesToMs } = await import('../core/video/lib/timing');
type ActionEvent = import('../core/schema').ActionEvent;
type CaptureResult = import('../core/capture/capture').CaptureResult;

/** One page with a sign-in, a dialog, two buttons that share a name, and a corner that turns black on the first press. */
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><style>
body{margin:0;font:16px sans-serif;background:#fff}header{padding:20px}button{height:40px;padding:0 20px;border:0;background:#1F6F4A;color:#fff}
dialog[open]{display:block;position:fixed;top:120px;width:420px;height:330px;overflow:auto;border:0;box-shadow:0 0 0 9999px #0003}
dialog div{margin:0 0 18px}input,select{display:block;height:36px}#gap{height:220px}#corner{position:fixed;left:0;bottom:0;width:24px;height:24px;background:#fff}
</style><header><button id="open">New item</button></header><main><ul id="list"></ul><p data-testid="hint">Prices are in dollars</p></main><div id="corner"></div>
<dialog id="d" aria-label="New item"><div><label>Name<input id="name"></label></div><div><label>Type<select id="type"><option>Frame</option><option>Lens</option></select></label></div>
<div><button type="button">Cancel</button> <button type="button">Cancel</button></div><div id="gap"></div><button id="save" type="button">Save</button></dialog>
<script>
const $=(id)=>document.getElementById(id);const draw=()=>{$('list').innerHTML=JSON.parse(localStorage.items||'[]').map(x=>'<li>'+x+'</li>').join('')};draw();
const first={};addEventListener('pointerdown',()=>{first.pressed=performance.now();$('corner').style.background='#000';requestAnimationFrame(()=>{first.drawing=performance.now()})},{once:true});
if(location.search==='?timed')new PerformanceObserver((l)=>{const e=l.getEntries()[0];first.shown=e.startTime+e.duration;navigator.sendBeacon('/timed',JSON.stringify(first))}).observe({type:'first-input'});
$('open').onclick=()=>$('d').show();
$('save').onclick=()=>{if(!window.forget)localStorage.items=JSON.stringify([$('name').value+' $18.50 '+$('type').value]);$('d').close();window.forget?$('list').innerHTML='<li>Fern $18.50</li>':draw()};
if(location.search==='?forget')window.forget=true;
</script></html>`;
const SIGN_IN = `<!doctype html><title>Sign in</title><label>Email<input id="e"></label><label>Password<input id="p" type="password"></label><button id="b">Sign in</button>
<script>document.getElementById('b').onclick=()=>{if(document.getElementById('p').value==='right'){document.cookie='in=1; path=/';location='/'}else document.body.append('Wrong password')}</script>`;

let server: Server;
/** What the page and the browser say about the first press: when it arrived, when the page began to draw it, and when it was on the screen. */
let first: { pressed: number; drawing: number; shown: number } | undefined;
const script = (change: (s: any) => void = () => undefined) => {
  const s = {
    schemaVersion: 1, id: 'sample', project: 'p', title: 'T', startPath: '/', features: ['a.b'],
    steps: [
      { id: 'open', action: 'click', target: { role: 'button', name: '[[New item]]' }, waitFor: { dialog: 'New item' }, caption: 'Press [[New item]]' },
      { id: 'name', action: 'fill', value: 'Fern', target: { role: 'textbox', name: 'Name' }, waitFor: { fieldUpdated: true }, caption: 'Write the name' },
      { id: 'type', action: 'select', option: 'Lens', target: { role: 'combobox', name: 'Type' }, waitFor: { fieldUpdated: true }, caption: 'Choose the type' },
      { id: 'save', action: 'click', target: { role: 'button', name: 'Save' }, waitFor: { dialogClosed: 'New item' }, caption: 'Press [[Save]]' },
    ],
    proof: { expect: { name: 'Fern', price: '$18.50' }, afterReload: true },
  };
  change(s);
  return ScenarioSchema.parse(s);
};
const film = async (name: string, change?: (s: any) => void, project = 'p') => capture({ scenario: script(change), project: await loadProject(project), dir: join(root, 'takes', name) });

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/timed') return void req.setEncoding('utf8').once('data', (body: string) => { first = JSON.parse(body); res.end(); });
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (req.url === '/away') return void res.writeHead(302, { location: 'https://example.com/' }).end();
    if (req.url === '/private' && !req.headers.cookie?.includes('in=1')) return void res.writeHead(302, { location: '/login' }).end();
    res.end(req.url === '/login' ? SIGN_IN : PAGE);
  });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  const url = `http://sample.localhost:${(server.address() as { port: number }).port}`;
  put(join(root, 'app/index.html'), PAGE);
  const file = { schemaVersion: 1, name: 'Sample', repo: 'app', url };
  put(join(root, 'projects/p/project.json'), { ...file, id: 'p' });
  put(join(root, 'projects/p/theme.json'), { accent: '#1F6F4A' });
  const signIn = { path: '/login', user: 'Email', password: 'Password', submit: 'Sign in', done: { target: { role: 'button', name: 'New item' } }, accounts: { owner: { user: 'T_USER', password: 'T_PASSWORD' } } };
  put(join(root, 'projects/locked/project.json'), { ...file, id: 'locked', signIn });
  put(join(root, 'projects/locked/theme.json'), { accent: '#1F6F4A' });
});
afterAll(async () => {
  await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  remove(root);
});

describe('a recording', () => {
  let done: CaptureResult;
  const actions = () => done.events.events.filter(isAction) as ActionEvent[];
  beforeAll(async () => { done = await film('ok', (s) => { s.startPath = '/?timed'; }); });

  it('knows where every press landed, as the page itself saw it', () => {
    expect(actions().map((a) => [a.stepId, a.type])).toEqual([['open', 'click'], ['name', 'fill'], ['type', 'select'], ['save', 'click']]);
    actions().filter((a) => a.point).forEach((a) => expect(containsPoint(a.rect!, a.point!)).toBe(true));
    expect(actions()[2]!.select).toEqual({ options: ['Frame', 'Lens'], chosenIndex: 1 });
    expect(actions()[3]!.rectBeforeScroll!.y).toBeGreaterThan(actions()[3]!.rect!.y);
  });
  // A slow computer draws a press late, and the film has to show exactly that. So the page is the measure here, not a fixed time.
  it('shows the press when the browser showed it, counted from its written time, in the size it promised', () => {
    const corner = execFileSync('ffmpeg', ['-v', 'error', '-i', done.recording.file, '-vf', 'crop=16:16:4:ih-20,scale=1:1,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
    const black = corner.findIndex((v) => v < 128);
    expect(black).toBeGreaterThan(0);
    const filmedAfter = framesToMs(black) - actions()[0]!.atMs;
    expect(filmedAfter).toBeGreaterThan(first!.drawing - first!.pressed - framesToMs(1));
    expect(filmedAfter).toBeLessThan(first!.shown - first!.pressed + framesToMs(1));
    expect(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', done.recording.file], { encoding: 'utf8' }).trim()).toBe('3840,2160');
  });
  it('ends with its proof, and leaves only the video behind', () => {
    expect(done.events.events.at(-1)).toMatchObject({ type: 'proof', passed: true });
    expect(readdirSync(join(root, 'takes/ok/raw'))).toEqual(['screen.mp4']);
  });
});

// These mostly wait for something that never comes, so they wait side by side.
describe.concurrent('a recording stops', () => {
  it('at two buttons with one name, with a picture, and without touching the last good recording', async () => {
    const raw = join(root, 'takes/twice/raw');
    mkdirSync(raw, { recursive: true });
    writeFileSync(join(raw, 'screen.mp4'), 'old');
    await expect(film('twice', (s) => { s.steps[3].target = { role: 'button', name: 'Cancel' }; })).rejects.toThrow(/2/);
    expect(readFileSync(join(raw, 'screen.mp4'), 'utf8')).toBe('old');
    expect(existsSync(join(raw, 'failure.png'))).toBe(true);
    expect(existsSync(join(root, 'takes/twice/events.json'))).toBe(false);
  });
  it('at a result that is not there', async () => {
    await expect(film('proof', (s) => { s.proof.expect.price = '$99.00'; })).rejects.toThrow(/\$99\.00|proof/i);
  });
});

describe.concurrent('a rehearsal', () => {
  const run = async (change?: (s: any) => void, project = 'p') => rehearse({ scenario: script(change), project: await loadProject(project), dir: mkdtempSync(join(root, 'rehearsal-')) });
  it('leaves one picture for each scene', async () => {
    expect((await run()).pictures.map((f) => basename(f))).toEqual(['01-open.png', '02-name.png', '03-type.png', '04-save.png', '05-proof.png']);
  });
  it('keeps a sharp picture from before and after every step, and where everything was', async () => {
    const dir = mkdtempSync(join(root, 'moments-'));
    await rehearse({ scenario: script(), project: await loadProject('p'), dir });
    const doc = EventsSchema.parse(JSON.parse(readFileSync(join(dir, 'rehearsal/events.json'), 'utf8')));
    const pictures = doc.screen.kind === 'pictures' ? doc.screen.pictures : [];
    expect([doc.source, pictures.length]).toEqual(['rehearsal', 4 * 2 + 1]);
    // The film shows the page from just before a press, so its picture has to be older than the press by at least a frame.
    doc.events.filter(isAction).forEach((a, i) => {
      expect(pictures[i * 2]!.atMs).toBeLessThan(a.atMs - framesToMs(1));
      expect(pictures[i * 2 + 1]!.atMs).toBeGreaterThanOrEqual(a.endMs ?? a.atMs);
    });
    // The width of a PNG is written at byte 16.
    pictures.forEach((p) => expect(readFileSync(join(dir, p.file)).readUInt32BE(16)).toBe(2 * doc.viewport.width));
  });
  it('finds a result that was drawn but never saved', async () => {
    await expect(run((s) => { s.startPath = '/?forget'; s.proof.expect = { price: '$18.50' }; })).rejects.toThrow(/gone after reloading/);
  });
  it('finds a button name in the words that is not on the page', async () => {
    await expect(run((s) => { s.steps[3].caption = 'Press [[Store it]]'; })).rejects.toThrow(/Store it/);
  });
  it.each<[string, object]>([
    ['a text that was there all along', { text: 'Prices are in dollars' }],
    ['the end of a dialog that was never open', { dialogClosed: 'New itm' }],
    ['the end of something that was never there', { gone: { role: 'option', name: 'Heron' } }],
  ])('refuses to wait for %s', async (_, waitFor) => {
    await expect(run((s) => { s.steps[3].waitFor = waitFor; })).rejects.toThrow(/Step save: .*already true before the step/);
  });
  it('can wait until something is gone', async () => {
    expect((await run((s) => { s.steps[3].waitFor = { gone: { role: 'button', name: '[[Save]]' } }; })).pictures).toHaveLength(5);
  });
  it('signs in first, with a password that only .env knows', async () => {
    process.env.T_USER = 'sam';
    process.env.T_PASSWORD = 'right';
    expect((await run((s) => { s.startPath = '/private'; }, 'locked')).pictures).toHaveLength(5);
  });
  it('never leaves the test host', async () => {
    await expect(run((s) => { s.startPath = '/away'; })).rejects.toThrow(/example\.com/);
  });
});

it('lists the names inside a dialog, after pressing what opens it', async () => {
  const look = async (open?: string[]) => (await lookAt({ project: await loadProject('p'), path: '/', open, dir: join(root, 'pages') })).outline;
  expect(await look()).not.toContain('Save');
  expect(await look(['New item'])).toContain('button "Save"');
  await expect(look(['New itm'])).rejects.toThrow(/New itm/);
});

it('compares values the way a person reads them', () => {
  expect([sameValue('1,250.00', '1250'), sameValue('', '0'), sameValue('SKU-1', 'SKU-2')]).toEqual([true, false, false]);
  expect([holds('Total: $37.00', '$37.00'), holds('Total: $137.00', '37.00')]).toEqual([true, false]);
  expect([pathMatches('/orders/*', '/orders/1042'), pathMatches('/orders/*', '/orders'), pathMatches('/orders', '/orders')]).toEqual([true, false, true]);
});

it('gives each picture its real length, and never films half a pixel', () => {
  expect(concatList([{ file: 'a.jpg', atMs: 1000 }, { file: 'b.jpg', atMs: 1050 }], 1550)).toBe("ffconcat version 1.0\nfile 'a.jpg'\nduration 0.050000\nfile 'b.jpg'\nduration 0.500000\nfile 'b.jpg'\n");
  expect(outputSize({ width: 1440, height: 810, scale: 2.6667 })).toEqual({ width: 3840, height: 2160, scale: 8 / 3 });
  expect(() => outputSize({ width: 1440, height: 810, scale: 1.25 })).toThrow();
});
