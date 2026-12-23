import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('project'));
const { REAL, put, remove } = await import('./workspace');
const { HOME } = await import('../core/files');
const { isAllowedHost } = await import('../core/capture/host-guard');
const { flatten, pickLabels } = await import('../core/labels');
const { initProject } = await import('../core/project/init');
const { loadProject, ownProjects, pickProject, listProjects } = await import('../core/project/load');
const { ProjectFileSchema, directionOf } = await import('../core/project/schema');
const { IDENTITY } = await import('../core/project/identity');
const { ThemeFileSchema, contrastRows, resolveTheme } = await import('../core/project/theme');
const { contrast } = await import('../core/project/color');
const { schemaFiles } = await import('../scripts/write-schemas');

beforeAll(() => put(join(root, 'my-app/index.html'), '<h1>Hi</h1>'));
afterAll(() => remove(root));

describe('a new project', () => {
  it('starts from two facts: where the code is, and where the app answers', async () => {
    initProject('shop', { repo: 'my-app', url: 'http://localhost:3000', name: 'My Shop' });
    const project = await loadProject('shop');
    expect(project).toMatchObject({ name: 'My Shop', repoDir: join(root, 'my-app'), sound: 'silent', approvals: true, direction: 'ltr' });
    expect([listProjects(), pickProject(undefined)]).toEqual([['shop'], 'shop']);
    for (const id of ['demo', 'demo-ar']) put(join(root, `projects/${id}/project.json`), {});
    expect([ownProjects(), pickProject(undefined)]).toEqual([['shop'], 'shop']);
    expect(() => initProject('shop', { repo: 'my-app', url: 'http://localhost:3000' })).toThrow(/already there/);
  });
  it('is refused for a live site, and leaves nothing behind', () => {
    expect(() => initProject('live', { repo: 'my-app', url: 'https://shop.example.com' })).toThrow();
    expect(existsSync(join(root, 'projects/live'))).toBe(false);
  });
  it('never takes a password, only the name of a variable', () => {
    const file = (password: string) => ({
      schemaVersion: 1, id: 'x', name: 'X', repo: '..',
      signIn: { path: '/login', user: 'Email', password: 'Password', submit: 'Sign in', done: { path: '/home' }, accounts: { owner: { user: 'STUDIO_USER', password } } },
    });
    expect(ProjectFileSchema.safeParse(file('STUDIO_PASSWORD')).success).toBe(true);
    expect(ProjectFileSchema.safeParse(file('hunter2')).success).toBe(false);
  });
});

it.each([
  ['http://localhost:3000', true], ['http://127.0.0.1:3000', true], ['http://shop.localhost:3000', true], ['http://shop.test', true], ['https://staging.example.com', true],
  ['https://example.com', false], ['http://localhost.evil.com', false], ['http://user@evil.com/.localhost', false], ['https://x.staging.example.com', false], ['nonsense', false],
])('may film %s: %s', (url, ok) => expect(isAllowedHost(url, ['staging.example.com'])).toBe(ok));

describe('the dictionary', () => {
  const all = flatten({ orders: { new: 'New order', left: '{n} left' }, nav: { orders: 'Orders' } });
  it('is flat, whatever the shape of the file', () => expect(all).toEqual({ 'orders.new': 'New order', 'orders.left': '{n} left', 'nav.orders': 'Orders' }));
  it('gives only the names an episode uses, with their slots filled, and stops on one that is gone', () => {
    expect(pickLabels(all, ['orders.left'], { n: '4' })).toEqual({ 'orders.left': '4 left' });
    expect(() => pickLabels(all, ['orders.gone'])).toThrow(/orders\.gone/);
  });
});

describe('the look', () => {
  it.each(['#1F6F4A', '#3B5BDB', '#E11D48', '#F59E0B', '#111111', '#FDE047', '#7C3AED', '#06B6D4'])('is readable from the single color %s', (accent) => {
    for (const stage of [undefined, '#FFFFFF', '#10204A', '#141414']) {
      const theme = resolveTheme(ThemeFileSchema.parse({ accent, stage }), 'ltr');
      expect(contrastRows(theme).filter((r) => !r.ok), `on ${stage ?? 'its own stage'}`).toEqual([]);
      expect(contrast(theme.stage.line, theme.stage.top)).toBeGreaterThanOrEqual(3);
      expect(theme.stage.light).toBe(stage === undefined || stage === '#FFFFFF');
    }
  });
  it('is the studio\'s own until a project says something else', () => {
    const own = resolveTheme(ThemeFileSchema.parse({}), 'ltr');
    expect([own.colors.accent, own.stage.light, own.signs]).toEqual([IDENTITY.blue, true, true]);
    expect(ThemeFileSchema.parse(JSON.parse(readFileSync(join(HOME, 'templates/project/theme.json'), 'utf8'))).accent).toBe(IDENTITY.blue);
  });
  it('never shows red or orange for a result that is right', () => {
    const done = (accent: string) => resolveTheme(ThemeFileSchema.parse({ accent }), 'ltr').colors.success;
    expect(['#7C3AED', '#1F6F4A'].map(done)).toEqual(['#7C3AED', '#1F6F4A']);
    expect(['#E11D48', '#F59E0B', '#111111'].map(done)).toEqual([IDENTITY.blue, IDENTITY.blue, IDENTITY.blue]);
  });
  it('lets a color you set win, and says when that makes words hard to read', () => {
    const theme = resolveTheme(ThemeFileSchema.parse({ accent: '#3B5BDB', stage: '#7C88B8' }), 'ltr');
    expect(theme.stage.top).toBe('#7C88B8');
    expect(contrastRows(theme).filter((r) => !r.ok).map((r) => r.name)).toContain('caption on the stage');
  });
  it('takes files only from its own two folders', () => {
    const logo = (file: string) => ThemeFileSchema.safeParse({ accent: '#3B5BDB', logo: { file, width: 1, height: 1 } }).success;
    expect([logo('brand/logo.svg'), logo('../secret.svg'), logo('brand/../../x.svg'), logo('/etc/x.svg')]).toEqual([true, false, false, false]);
  });
  it('measures contrast the way WCAG does', () => expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21));
});

it.each([['en', 'ltr'], ['ar-EG', 'rtl'], ['he', 'rtl'], ['ur', 'rtl'], ['tr', 'ltr']])('reads %s as %s', (language, dir) => expect(directionOf({ language, dir: undefined })).toBe(dir));

it('has JSON schemas that match the code. Run `pnpm schemas` when this fails', () => {
  for (const [name, text] of Object.entries(schemaFiles())) expect(readFileSync(join(HOME, 'schemas', name), 'utf8'), name).toBe(text);
  expect(REAL).toBe(HOME);
});
