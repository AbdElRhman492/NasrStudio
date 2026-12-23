import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('study'));
const { REAL, copy, edit, put, remove } = await import('./workspace');
const { loadProject } = await import('../core/project/load');
const { checkPlan, checkStudy } = await import('../core/study/check');
const { changedLabels, staleReport } = await import('../core/study/stale');

const demo = join(root, 'projects/demo');
const inModule = (name: string, change: (m: any) => void) => edit(join(demo, `study/modules/${name}.json`), change);
const problems = async () => (await checkStudy(await loadProject('demo'))).problems.join('\n');

beforeEach(() => {
  remove(join(root, 'projects'));
  remove(join(root, 'episodes'));
  copy(join(REAL, 'projects/demo'), demo);
  // The adapter only starts the app, and nothing here opens it.
  remove(join(demo, 'adapter.ts'));
  edit(join(demo, 'project.json'), (p) => { p.url = 'http://localhost:4310'; });
});
afterAll(() => remove(root));

describe('a study', () => {
  it('is finished when every claim is in the code and every page has a home', async () => {
    const r = await checkStudy(await loadProject('demo'));
    expect([r.problems, r.missingModules, r.routes]).toEqual([[], [], { total: 3, open: [] }]);
    expect(r.study.modules.flatMap((m) => m.features)).toHaveLength(5);
  });

  it('does not mind how the quoted code is laid out', async () => {
    inModule('plants', (m) => { m.features[0].steps[0].evidence[0].quote = "title: t('plants.add'),\n      action:   t('plants.save')"; });
    expect(await problems()).toBe('');
  });

  it.each<[string, (m: any) => void, RegExp]>([
    ['a quote that is not in the file', (m) => { m.features[0].rules[0].evidence[0].quote = 'if (!name) throw new Error("Ten plants at most")'; }, /plants\.add, rule 1: this is not in server\.mjs/],
    ['a file that is not there', (m) => { m.features[0].steps[0].evidence[0].file = 'public/pages/shelf.js'; }, /there is no file public\/pages\/shelf\.js/],
    ['a file outside the app', (m) => { m.features[0].steps[0].evidence[0].file = '../project.json'; }, /there is no file \.\.\/project\.json/],
    ['a button name that was made up', (m) => { m.features[0].steps[2].do = 'Press [[Create plant]]'; }, /\[\[Create plant\]\] is not in the dictionary/],
    ['a dictionary key that was made up', (m) => { m.features[0].steps[2].do = 'Press {{plants.create}}'; }, /\{\{plants\.create\}\} is not in the app's dictionary/],
    ['a feature filed under the wrong module', (m) => { m.features[0].id = 'orders.add'; }, /should start with "plants\."/],
    ['a role nobody described', (m) => { m.features[0].roles = ['manager']; }, /a role that is not in app\.json: manager/],
  ])('is stopped by %s', async (_, change, message) => {
    inModule('plants', change);
    expect(await problems()).toMatch(message);
  });

  it('cannot forget a page or a module without saying so', async () => {
    put(join(demo, 'app/public/pages/reports.js'), 'export const reportsPage = () => {};');
    remove(join(demo, 'study/modules/customers.json'));
    const r = await checkStudy(await loadProject('demo'));
    expect([r.routes.open, r.missingModules]).toEqual([['public/pages/customers.js', 'public/pages/reports.js'], ['customers']]);
    edit(join(demo, 'study/app.json'), (a) => { a.leftOut = [{ file: 'public/pages/reports.js', reason: 'Not finished yet' }]; });
    expect((await checkStudy(await loadProject('demo'))).routes.open).toEqual(['public/pages/customers.js']);
  });
});

describe('a plan', () => {
  const check = (change: (p: any) => void) => {
    edit(join(demo, 'plan.json'), change);
    return checkPlan({ id: 'demo', folder: demo }).problems.join('\n');
  };
  it('covers every feature, and knows which scripts are written', () => {
    copy(join(REAL, 'episodes/first-sale'), join(root, 'episodes/first-sale'));
    expect(checkPlan({ id: 'demo', folder: demo })).toMatchObject({ problems: [], written: ['first-sale'], waiting: ['pack-an-order', 'restock'] });
  });
  it.each<[string, (p: any) => void, RegExp]>([
    ['a feature nobody planned', (p) => { p.leftOut = []; }, /customers\.add has no episode/],
    ['a feature that is not in the study', (p) => { p.series[0].episodes[0].features.push('plants.sell'); }, /plants\.sell is not in the study/],
    ['an episode that comes before what it needs', (p) => { p.series[0].episodes[0].after = ['restock']; }, /first-sale comes after restock/],
    ['two episodes with one name', (p) => { p.series[1].episodes[0].id = 'first-sale'; }, /Two episodes are called first-sale/],
  ])('is stopped by %s', (_, change, message) => expect(check(change)).toMatch(message));
});

describe('a film that no longer matches the app', () => {
  it('is found when a button is renamed or gone', () =>
    expect(changedLabels({ 'a.new': 'New', 'a.save': 'Save' }, { 'a.new': 'Add' })).toEqual(['"New" is now "Add" (a.new)', '"Save" is now "gone" (a.save)']));

  it('is found when the code behind its steps changes, and only then', async () => {
    const git = (...args: string[]) => execFileSync('git', ['-C', join(demo, 'app'), '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' }).trim();
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'first');
    copy(join(REAL, 'episodes/first-sale'), join(root, 'episodes/first-sale'));
    const labels = JSON.parse(readFileSync(join(demo, 'app/locales/en.json'), 'utf8'));
    const { keys } = await import('./keys');
    put(join(root, 'episodes/first-sale/events.json'), {
      schemaVersion: 1, episodeId: 'first-sale', source: 'capture', viewport: { width: 1280, height: 720, scale: 3 }, screen: { kind: 'video', file: 'raw/screen.mp4', durationMs: 9000 },
      capturedAt: '2026-01-01T12:00:00.000Z', revision: git('rev-parse', 'HEAD'), labels: keys(labels, 'first-sale', root),
      events: [{ type: 'proof', atMs: 1000, passed: true, actual: {} }],
    });
    const reasons = async () => (await staleReport(await loadProject('demo'))).find((r) => r.id === 'first-sale')!.reasons;
    expect(await reasons()).toEqual([]);
    put(join(demo, 'app/public/style.css'), 'body { color: red }');
    expect(await reasons()).toEqual([]);
    put(join(demo, 'app/public/pages/orders.js'), 'export const ordersPage = () => {};');
    expect(await reasons()).toEqual(['the code behind it changed: public/pages/orders.js']);
  });
});
