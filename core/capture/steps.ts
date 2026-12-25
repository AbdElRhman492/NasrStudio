import type { Locator, Page } from 'playwright';
import {
  labelsIn, namedStep, namedTarget, resolveText, sceneGroups, type ActionEvent, type Dictionary, type Rect, type Scenario, type Step, type StudioEvent,
} from '../schema';
import { containsPoint, restPoint, union } from '../video/lib/geometry';
import type { Proof, ProofResult } from './adapter';
import {
  areaOf, clipToPage, contentRectOf, dialogNamed, exactlyOne, findTarget, firstLine, labelRectOf, namesOnPage, occupiedRects, rectOf, sameValue, settledRect, targetLocator, type Found,
} from './page-tools';
import { shows } from './proof';

/** `film` moves at a speed people can follow. `rehearsal` does exactly the same things without the waiting. */
export type Pace = { keyMs: number; betweenMs: number; beforeTypingMs: number; menuMs: number; tailMs: number };
export const FILM: Pace = { keyMs: 90, betweenMs: 600, beforeTypingMs: 300, menuMs: 250, tailMs: 1200 };
export const REHEARSAL: Pace = { keyMs: 5, betweenMs: 120, beforeTypingMs: 0, menuMs: 0, tailMs: 0 };

const WAIT_MS = 15_000;

type Press = { atMs: number; x: number; y: number };
export type Pointer = { last: () => Press | undefined; reset: () => void };
export type Stage = {
  page: Page;
  viewport: { width: number; height: number };
  labels: Dictionary;
  pace: Pace;
  pointer: Pointer;
  toVideoMs: (epochMs: number) => number;
  checkHost: () => void;
  proofs: Record<string, Proof>;
  /** Called when a scene has finished, for a rehearsal picture. */
  onScene?: (sceneId: string) => Promise<void>;
  /** Called when the page stands ready for an action, when the answer is there, and at the proof. A storyboard is drawn on these pictures. */
  onMoment?: (atMs: number) => Promise<void>;
};

const POINTER_BINDING = '__studioPointer';

/** The page itself says when and where a press arrived, instead of guessing from the time of the command. */
export const listenToPointer = async (page: Page): Promise<Pointer> => {
  let last: Press | undefined;
  await page.exposeBinding(POINTER_BINDING, (_src, p: Press) => { last = p; });
  await page.addInitScript((name) => {
    addEventListener('pointerdown', (e) => {
      const send = (window as unknown as Record<string, (p: unknown) => void>)[name];
      send?.({ atMs: performance.timeOrigin + performance.now(), x: e.clientX, y: e.clientY });
    }, { capture: true });
  }, POINTER_BINDING);
  return { last: () => last, reset: () => { last = undefined; } };
};

const visibleRect = (r: Rect, s: Stage, name: string): Rect => {
  const clipped = clipToPage(r, s.viewport);
  if (!clipped) throw new Error(`${name} is outside the visible part of the page`);
  return clipped;
};

const bringIntoView = async (el: Found, s: Stage): Promise<{ rect: Rect; rectBeforeScroll?: Rect }> => {
  const before = await rectOf(el.locator);
  // This also counts being cut off by a scrolling box, not only by the page.
  const shown = await el.locator.evaluate(
    (node) => new Promise<boolean>((done) => {
      const seen = new IntersectionObserver(([entry]) => { seen.disconnect(); done(entry!.intersectionRatio > 0.99); });
      seen.observe(node);
    }),
  );
  if (shown) return { rect: visibleRect(before, s, el.name) };
  await el.locator.evaluate((node) => node.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  return { rect: visibleRect(await settledRect(el.locator), s, el.name), rectBeforeScroll: before };
};

const fieldValue = (el: Found): Promise<string> =>
  el.locator.evaluate((node) => (node instanceof HTMLSelectElement ? (node.selectedOptions[0]?.label ?? '') : 'value' in node ? String(node.value) : (node.textContent ?? '')));

const act = async (step: Step, el: Found | undefined, s: Stage): Promise<ActionEvent> => {
  const { page, pace, pointer, toVideoMs } = s;
  const now = () => toVideoMs(Date.now());
  if (step.action === 'goto') {
    const atMs = now();
    await page.goto(new URL(step.path, page.url()).href, { waitUntil: 'load' });
    return { type: 'goto', stepId: step.id, atMs };
  }
  if (!el) throw new Error('This step has no target');
  const place = await bringIntoView(el, s);
  const label = await labelRectOf(el.locator);
  const labelRect = label ? clipToPage(label, s.viewport) : undefined;
  const around = await areaOf(el.locator);
  const area = around ? clipToPage(around, s.viewport) : undefined;
  const avoid = (await occupiedRects(el.locator)).flatMap((r) => clipToPage(r, s.viewport) ?? []);
  await s.onMoment?.(now());
  const base = { stepId: step.id, ...place, ...(labelRect ? { labelRect } : {}), ...(area ? { area } : {}), avoid, label: el.name };

  const press = async () => {
    pointer.reset();
    const at = restPoint({ x: 0, y: 0, w: place.rect.w, h: place.rect.h });
    await el.locator.click({ position: at });
    const p = pointer.last();
    if (!p) throw new Error(`The press on ${el.name} never reached the page`);
    if (!containsPoint(place.rect, p)) throw new Error(`${el.name} moved just before it was pressed, so the cursor would point at the wrong place`);
    return { atMs: toVideoMs(p.atMs), point: { x: p.x, y: p.y } };
  };

  switch (step.action) {
    case 'click':
      return { type: 'click', ...base, ...(await press()) };
    case 'press': {
      await el.locator.focus();
      const atMs = now();
      await el.locator.press(step.key);
      return { type: 'press', ...base, atMs };
    }
    case 'fill': {
      const pressed = await press();
      if ((await fieldValue(el)) !== '') await el.locator.selectText();
      await page.waitForTimeout(pace.beforeTypingMs);
      const typingFromMs = now();
      await el.locator.pressSequentially(step.value, { delay: pace.keyMs });
      return { type: 'fill', ...base, ...pressed, typingFromMs, endMs: now(), text: step.value };
    }
    case 'point': {
      const more = step.upTo && (await findTarget(page, step.upTo));
      const isBox = !('role' in step.target) || step.target.role === 'region' || step.target.role === 'listitem';
      const rect = more ? visibleRect(union(place.rect, await rectOf(more.locator)), s, more.name)
        : isBox ? visibleRect(await contentRectOf(el.locator), s, el.name) : place.rect;
      const point = restPoint(rect);
      const atMs = now();
      // The real mouse goes there too, so the last button does not stay lit.
      await page.mouse.move(point.x, point.y);
      return { type: 'point', ...base, rect, atMs, point };
    }
    case 'select': {
      const options = await el.locator.evaluate((node) =>
        node instanceof HTMLSelectElement ? [...node.options].filter((o) => !o.hidden && !o.disabled).map((o) => o.label) : null,
      );
      if (!options) throw new Error(`${el.name} is not a plain <select>. Use two click steps: open it, then press the option. docs/scenario.md has an example`);
      const chosenIndex = options.indexOf(step.option);
      if (chosenIndex === -1) throw new Error(`"${step.option}" is not one of the options of ${el.name}. They are: ${options.join(', ')}`);
      const atMs = now();
      await el.locator.focus();
      await page.waitForTimeout(pace.menuMs);
      await el.locator.selectOption({ label: step.option });
      return { type: 'select', ...base, atMs, endMs: now(), point: restPoint(place.rect), select: { options, chosenIndex } };
    }
  }
};

/** `/orders/*` matches `/orders/17`, and nothing deeper. */
export const pathMatches = (pattern: string, path: string): boolean => {
  const trim = (p: string) => (p.length > 1 ? p.replace(/\/$/, '') : p);
  const [want, have] = [trim(pattern).split('/'), trim(path).split('/')];
  return want.length === have.length && want.every((part, i) => (part === '*' ? have[i] !== '' : part === have[i]));
};

/** A result that is there before anybody presses proves nothing, and the film would run on without the app having done its part. */
const alreadyTrue = async (page: Page, w: Step['waitFor']): Promise<boolean> => {
  const seen = (l: Locator) => l.filter({ visible: true }).count();
  if ('dialog' in w) return (await seen(dialogNamed(page, w.dialog))) > 0;
  if ('dialogClosed' in w) return (await seen(dialogNamed(page, w.dialogClosed))) === 0;
  if ('text' in w) return (await seen(page.getByText(w.text, { exact: true }))) > 0;
  if ('gone' in w) return (await seen(targetLocator(page, w.gone).locator)) === 0;
  if ('target' in w) {
    const count = await seen(targetLocator(page, w.target).locator);
    return 'row' in w.target && w.target.row ? count === w.target.row.of : count > 0;
  }
  return 'path' in w && pathMatches(w.path, new URL(page.url()).pathname);
};

/** Waits for something that can be seen, never for a fixed time. Returns where it is, when it is somewhere. */
export const waitForResult = async (page: Page, w: Step['waitFor'], field?: { el: Found; wanted: string }): Promise<Rect | undefined> => {
  if ('shown' in w) return undefined;
  if ('dialog' in w) return settledRect(await exactlyOne(dialogNamed(page, w.dialog), `the dialog "${w.dialog}"`, WAIT_MS));
  if ('dialogClosed' in w) {
    await dialogNamed(page, w.dialogClosed).waitFor({ state: 'hidden', timeout: WAIT_MS }).catch(() => { throw new Error(`The dialog "${w.dialogClosed}" did not close`); });
    return undefined;
  }
  if ('text' in w) return settledRect(await exactlyOne(page.getByText(w.text, { exact: true }), `the text "${w.text}"`, WAIT_MS));
  if ('target' in w) return settledRect((await findTarget(page, w.target, WAIT_MS)).locator);
  if ('gone' in w) {
    const { locator, name } = targetLocator(page, w.gone);
    await locator.filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: WAIT_MS }).catch(() => { throw new Error(`${name} is still on the page`); });
    return undefined;
  }
  if ('path' in w) {
    await page.waitForURL((url) => pathMatches(w.path, url.pathname), { timeout: WAIT_MS }).catch(() => { throw new Error(`The page is still ${new URL(page.url()).pathname}, not ${w.path}`); });
    return undefined;
  }
  if (!field) throw new Error('fieldUpdated needs a field');
  const deadline = Date.now() + WAIT_MS;
  for (let has = await fieldValue(field.el); !sameValue(has, field.wanted); has = await fieldValue(field.el)) {
    if (Date.now() > deadline) throw new Error(`${field.el.name} holds "${has}" instead of "${field.wanted}"`);
    await page.waitForTimeout(50);
  }
  return union(await settledRect(field.el.locator), (await labelRectOf(field.el.locator)) ?? undefined);
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Remembers every name the page has shown, so a caption can be checked against what was really there. */
const watchNames = (s: Stage) => {
  let scene = new Set<string>();
  const film = new Set<string>();
  return {
    startScene: () => { scene = new Set(); },
    look: async () => {
      for (const n of await namesOnPage(s.page)) {
        scene.add(n);
        film.add(n);
      }
    },
    check: (texts: (string | undefined)[], where: 'scene' | 'film') => {
      const seen = where === 'scene' ? scene : film;
      const wrong = texts.filter((t) => t !== undefined).flatMap((t) => labelsIn(resolveText(t, s.labels))).filter((l) => !seen.has(clean(l)));
      if (wrong.length === 0) return;
      const near = [...seen].filter((n) => wrong.some((l) => n.toLowerCase().includes(clean(l).toLowerCase().split(' ')[0]!)) && n.length < 60).slice(0, 5);
      throw new Error(`The words name ${wrong.map((l) => `[[${l}]]`).join(', ')}, and the page never showed that.${near.length > 0 ? ` It did show: ${near.map((n) => `"${n}"`).join(', ')}` : ''}`);
    },
  };
};

export const checkProof = (page: Page, scenario: Scenario, labels: Dictionary, proofs: Record<string, Proof>): Promise<ProofResult> => {
  const { type, expect, in: where } = scenario.proof;
  if (type === 'shows') return shows(page, expect, where && namedTarget(where, labels));
  const own = proofs[type];
  if (!own) throw new Error(`There is no proof called ${type}. Add it to \`proofs\` in the adapter, or use \`shows\``);
  return own(page, expect);
};

export const runSteps = async (scenario: Scenario, s: Stage): Promise<StudioEvent[]> => {
  const { page, pace, toVideoMs } = s;
  const events: StudioEvent[] = [];
  const now = () => toVideoMs(Date.now());
  const names = watchNames(s);
  for (const { head, steps } of sceneGroups(scenario)) {
    names.startScene();
    for (const raw of steps) {
      await page.waitForTimeout(pace.betweenMs);
      const step = namedStep(raw, s.labels);
      try {
        const el = 'target' in step ? await findTarget(page, step.target) : undefined;
        await names.look();
        if (step.action !== 'goto' && (await alreadyTrue(page, step.waitFor))) throw new Error(`waitFor ${JSON.stringify(step.waitFor)} is already true before the step. Wait for something that only this step brings`);
        events.push(await act(step, el, s));
        const wanted = step.action === 'fill' ? step.value : step.action === 'select' ? step.option : undefined;
        const found = await waitForResult(page, step.waitFor, el && wanted !== undefined ? { el, wanted } : undefined);
        const rect = found && clipToPage(found, s.viewport);
        const atMs = now();
        events.push({ type: 'result', stepId: step.id, atMs, ...(rect ? { rect } : {}) });
        await s.onMoment?.(atMs);
        s.checkHost();
        await names.look();
      } catch (err) {
        throw new Error(`Step ${step.id}: ${firstLine(err)}`);
      }
    }
    try {
      names.check([head.caption, head.narration, ...steps.map((x) => x.callout)], 'scene');
    } catch (err) {
      throw new Error(`Scene ${head.id}: ${firstLine(err)}`);
    }
    await s.onScene?.(head.id);
  }
  await page.waitForTimeout(pace.betweenMs);
  const { passed, actual, rect } = await checkProof(page, scenario, s.labels, s.proofs);
  if (!passed) throw new Error(`The proof failed. Expected ${JSON.stringify(scenario.proof.expect)} and found ${JSON.stringify(actual)}`);
  await names.look();
  names.check([scenario.proof.caption, scenario.title, scenario.result, scenario.summary], 'film');
  const clipped = rect && clipToPage(rect, s.viewport);
  const atMs = now();
  events.push({ type: 'proof', atMs, passed, actual, ...(clipped ? { rect: clipped } : {}) });
  await s.onMoment?.(atMs);
  await s.onScene?.('proof');
  await page.waitForTimeout(pace.tailMs);
  return events;
};
