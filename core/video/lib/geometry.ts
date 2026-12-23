import type { Rect, View } from '../../schema';

export type Size = { w: number; h: number };
export type Page = { width: number; height: number };

const FRAME_MARGIN = 40;
/** A zoom below this is not noticeable, so the whole page stays in view. */
const MIN_USEFUL_ZOOM = 1.08;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The tip sits under the words, not on them: the arrow hangs down from its tip, so the name stays readable. */
export const restPoint = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h - Math.min(5, r.h * 0.15) });

export const union = (a: Rect, b?: Rect): Rect => {
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** Half a pixel of slack, so rounding never fails an element on the edge. */
export const contains = (outer: Rect, inner: Rect, slack = 0.5): boolean =>
  inner.x >= outer.x - slack &&
  inner.y >= outer.y - slack &&
  inner.x + inner.w <= outer.x + outer.w + slack &&
  inner.y + inner.h <= outer.y + outer.h + slack;

export const containsPoint = (r: Rect, p: { x: number; y: number }): boolean =>
  contains(r, { x: p.x, y: p.y, w: 0, h: 0 }, 0);

export const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const FULL_VIEW = (page: Page): View => ({ zoom: 1, cx: page.width / 2, cy: page.height / 2 });

export const viewRect = (v: View, page: Page): Rect => {
  const w = page.width / v.zoom;
  const h = page.height / v.zoom;
  return { x: v.cx - w / 2, y: v.cy - h / 2, w, h };
};

const WHOLE_DIALOG_ZOOM = 0.85;

/** Moves the center until the whole part is visible, when `size` is big enough for it. Otherwise leaves it alone. */
const showWhole = (at: number, size: number, from: number, length: number): number =>
  length + FRAME_MARGIN * 2 > size ? at : clamp(at, from + length + FRAME_MARGIN - size / 2, from - FRAME_MARGIN + size / 2);

/**
 * `keep` must be visible in full (a dialog that opened, say), even if the zoom ends up smaller than asked.
 * `within` is the dialog around the target: it is shown whole when the zoom allows, so its text is not cut at the side.
 * `area` is the working part of the page: a tighter shot stays inside it, so the side menu does not take half the picture.
 */
export const fitView = (o: { focus: Rect; keep?: Rect; within?: Rect; area?: Rect; zoom: number; viewport: Page }): View => {
  const { width, height } = o.viewport;
  const must = o.keep ?? o.focus;
  const zoomFor = (r: Rect) => clamp(Math.min(o.zoom, width / (r.w + FRAME_MARGIN * 2), height / (r.h + FRAME_MARGIN * 2)), 1, 2);
  // A little less zoom is a fair price for a dialog that is not cut. A lot less is not.
  const whole = zoomFor(union(must, o.within));
  const zoom = whole >= zoomFor(must) * WHOLE_DIALOG_ZOOM ? whole : zoomFor(must);
  if (zoom < MIN_USEFUL_ZOOM) return FULL_VIEW(o.viewport);

  const w = width / zoom;
  const h = height / zoom;
  const wanted = center(o.focus);
  // As close to the target as possible, then as much of the dialog as fits. The part that has to be seen has the last word.
  const box = o.within ?? must;
  const cx = showWhole(showWhole(wanted.x, w, box.x, box.w), w, must.x, must.w);
  const cy = showWhole(showWhole(wanted.y, h, box.y, box.h), h, must.y, must.h);
  const side = o.area && o.area.w >= w ? o.area : { x: 0, w: width };
  return { zoom, cx: clamp(cx, side.x + w / 2, side.x + side.w - w / 2), cy: clamp(cy, h / 2, height - h / 2) };
};

const CALLOUT_GAP = 18;

/** Returns null when there is no free spot. A missing callout is better than one that covers a price. */
export const placeCallout = (o: { target: Rect; size: Size; visible: Rect; avoid: Rect[] }): Rect | null => {
  const { target: t, size } = o;
  const mid = center(t);
  const spots = [
    { x: mid.x - size.w / 2, y: t.y + t.h + CALLOUT_GAP },
    { x: mid.x - size.w / 2, y: t.y - CALLOUT_GAP - size.h },
    { x: t.x - CALLOUT_GAP - size.w, y: mid.y - size.h / 2 },
    { x: t.x + t.w + CALLOUT_GAP, y: mid.y - size.h / 2 },
  ].map((p) => ({ ...p, ...size }));
  return spots.find((r) => contains(o.visible, r) && ![t, ...o.avoid].some((a) => intersects(a, r))) ?? null;
};

export const SELECT_ROW_HEIGHT = 36;
const SELECT_PADDING = 6;

/** The menu that is drawn and the cursor that moves over it use the same numbers, so they cannot drift apart. */
export const selectMenuLayout = (field: Rect, count: number, page: Page): { menu: Rect; rows: Rect[] } => {
  const h = count * SELECT_ROW_HEIGHT + SELECT_PADDING * 2;
  const below = field.y + field.h + 4;
  const y = below + h <= page.height ? below : Math.max(0, field.y - 4 - h);
  const menu = { x: field.x, y, w: field.w, h };
  const rows = Array.from({ length: count }, (_, i) => ({
    x: menu.x + SELECT_PADDING,
    y: y + SELECT_PADDING + i * SELECT_ROW_HEIGHT,
    w: menu.w - SELECT_PADDING * 2,
    h: SELECT_ROW_HEIGHT,
  }));
  return { menu, rows };
};
