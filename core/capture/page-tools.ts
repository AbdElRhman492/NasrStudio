import type { Locator, Page } from 'playwright';
import type { Rect, Target } from '../schema';

const FIND_MS = 10_000;

/** What went wrong, without Playwright's long call log. That log can also repeat a value that was typed. */
export const firstLine = (err: unknown): string => (err instanceof Error ? err.message : String(err)).split('\n')[0]!;

/** Stops when the element is missing or appears more than once. Guessing the wrong button would teach people the wrong thing. */
export const exactlyOne = async (locator: Locator, name: string, timeoutMs = FIND_MS): Promise<Locator> => {
  const visible = locator.filter({ visible: true });
  await visible.first().waitFor({ state: 'visible', timeout: timeoutMs }).catch(() => {
    throw new Error(`Cannot find ${name} on the page`);
  });
  const count = await visible.count();
  if (count > 1) throw new Error(`${name} is on the page ${count} times. Say which one with \`inDialog\` or \`row\``);
  return visible;
};

export const dialogNamed = (page: Page, name: string): Locator => page.getByRole('dialog', { name, exact: true }).or(page.getByRole('alertdialog', { name, exact: true }));

export type Found = { locator: Locator; name: string };

export const targetLocator = (page: Page, t: Target): Found => {
  if ('testId' in t) return { locator: page.getByTestId(t.testId), name: `test id "${t.testId}"` };
  if ('css' in t) return { locator: page.locator(t.css), name: t.css };
  if ('contains' in t) return { locator: page.getByRole(t.role).filter({ hasText: t.contains }), name: `the ${t.role} with "${t.contains}"` };
  const scope = t.inDialog ? dialogNamed(page, t.inDialog) : page;
  return { locator: scope.getByRole(t.role, { name: t.name, exact: true }), name: `the ${t.role} "${t.name}"` };
};

/** The element itself, once it is certain there is only one. When the script asks for a row, the number of rows has to match too. */
export const findTarget = async (page: Page, t: Target, timeoutMs = FIND_MS): Promise<Found> => {
  const { locator, name } = targetLocator(page, t);
  if (!('row' in t) || !t.row) return { locator: await exactlyOne(locator, name, timeoutMs), name };
  const { at, of } = t.row;
  const rows = locator.filter({ visible: true });
  await rows.nth(of - 1).waitFor({ state: 'visible', timeout: timeoutMs }).catch(() => undefined);
  const count = await rows.count();
  if (count !== of) throw new Error(`${name} is on the page ${count} times, and the script expects ${of}`);
  return { locator: rows.nth(at - 1), name: `${name} in row ${at}` };
};

export const clipToPage = (r: Rect, page: { width: number; height: number }): Rect | undefined => {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  const w = Math.min(page.width, r.x + r.w) - x;
  const h = Math.min(page.height, r.y + r.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : undefined;
};

export const rectOf = async (locator: Locator): Promise<Rect> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element disappeared before it could be measured');
  return { x: box.x, y: box.y, w: box.width, h: box.height };
};

/** Waits for the element to stop moving, so the place that is saved is the place the viewer sees. */
export const settledRect = async (locator: Locator): Promise<Rect> => {
  const page = locator.page();
  let last = await rectOf(locator);
  for (let still = 0, tries = 0; still < 3 && tries < 60; tries++) {
    await page.waitForTimeout(34);
    const now = await rectOf(locator);
    const same = Math.abs(now.x - last.x) + Math.abs(now.y - last.y) + Math.abs(now.w - last.w) + Math.abs(now.h - last.h) < 0.5;
    still = same ? still + 1 : 0;
    last = now;
  }
  return last;
};

export const labelRectOf = (locator: Locator): Promise<Rect | null> =>
  locator.evaluate((el) => {
    const label = (el as HTMLInputElement).labels?.[0];
    if (!label || label.contains(el)) return null;
    const r = label.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  });

export const areaOf = (locator: Locator): Promise<Rect | null> =>
  locator.evaluate((el) => {
    const r = el.closest('main, [role=main]')?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  });

const CONTENT_PADDING = 12;
/** A box can be as wide as the page with words only in its middle. Pointing at the words themselves lets the camera come close. */
export const contentRectOf = async (locator: Locator): Promise<Rect> => {
  const box = await rectOf(locator);
  const words = await locator.evaluate((el) => {
    const range = document.createRange();
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const rects: DOMRect[] = [...el.querySelectorAll('button, a, input, svg')].map((x) => x.getBoundingClientRect());
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode);
      rects.push(...range.getClientRects());
    }
    const seen = rects.filter((r) => r.width > 1 && r.height > 1);
    if (seen.length === 0) return null;
    const [x, y] = [Math.min(...seen.map((r) => r.left)), Math.min(...seen.map((r) => r.top))];
    return { x, y, w: Math.max(...seen.map((r) => r.right)) - x, h: Math.max(...seen.map((r) => r.bottom)) - y };
  });
  if (!words) return box;
  const x = Math.max(box.x, words.x - CONTENT_PADDING);
  const y = Math.max(box.y, words.y - CONTENT_PADDING);
  return { x, y, w: Math.min(box.x + box.w, words.x + words.w + CONTENT_PADDING) - x, h: Math.min(box.y + box.h, words.y + words.h + CONTENT_PADDING) - y };
};

/** Every word or field that can really be seen, apart from the element itself. A callout never stands on one of them. */
export const occupiedRects = (locator: Locator): Promise<Rect[]> =>
  locator.evaluate((target) => {
    const hasText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    return [...document.body.querySelectorAll('*')]
      .filter((el) => !target.contains(el) && !el.contains(target) && (hasText(el) || el.matches('input,select,textarea,button,img')))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => {
        if (r.width === 0 || r.height === 0) return false;
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top !== null && el.contains(top);
      })
      .map(({ r }) => ({ x: r.x, y: r.y, w: r.width, h: r.height }));
  });

/**
 * Every name the page shows right now: text, field labels, placeholders, menu options, and names meant for screen readers.
 * A caption may only name a button that is in this list.
 */
export const namesOnPage = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const names = new Set<string>();
    const add = (s: string | null | undefined) => { const t = s?.replace(/\s+/g, ' ').trim(); if (t) names.add(t); };
    for (const el of document.body.querySelectorAll('*')) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
      const r = el.getBoundingClientRect();
      const inMenu = el instanceof HTMLOptionElement;
      if (!inMenu && (r.width === 0 || r.height === 0 || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) continue;
      for (const n of el.childNodes) if (n.nodeType === Node.TEXT_NODE) add(n.textContent);
      if (el.matches('button, a, label, summary, option, h1, h2, h3, h4, h5, h6, th, td, li, [role]') && (el.textContent?.length ?? 0) < 200) add(el.textContent);
      for (const a of ['aria-label', 'placeholder', 'title', 'alt']) add(el.getAttribute(a));
      if (el instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(el.type)) add(el.value);
    }
    return [...names];
  });

/** "1,250.00", "1250" and the same number in Arabic digits are one value. */
export const plainValue = (s: string): string =>
  s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\u066B/g, '.').replace(/(\d)[,\u066C\u00A0\u202F](?=\d{3}(?!\d))/g, '$1').replace(/\s+/g, ' ').trim();

export const sameValue = (a: string, b: string): boolean => {
  const [x, y] = [plainValue(a), plainValue(b)];
  if (x === y) return true;
  return x !== '' && y !== '' && Number(x.replace(/[,\s]/g, '')) === Number(y.replace(/[,\s]/g, ''));
};
