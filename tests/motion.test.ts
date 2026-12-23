import { describe, expect, it } from 'vitest';
import type { View } from '../core/schema';
import { splitBidi } from '../core/video/lib/bidi';
import { FULL_VIEW, contains, containsPoint, fitView, intersects, placeCallout, restPoint, selectMenuLayout, viewRect } from '../core/video/lib/geometry';
import { cameraMoveMs, glide, mixView } from '../core/video/lib/motion';
import { poseAt } from '../core/video/lib/pose';
import { phrasesOf } from '../core/video/lib/words';
import { film } from './fixtures';

const page = { width: 1440, height: 810 };
const frames = <T,>(n: number, f: (p: number) => T) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const changes = (v: number[]) => v.slice(1).map((x, i) => x - v[i]!);

describe('a move', () => {
  const path = frames(35, glide);
  it('starts and lands exactly, and never goes back', () => {
    expect([path[0], path.at(-1)]).toEqual([0, 1]);
    changes(path).forEach((d) => expect(d).toBeGreaterThanOrEqual(0));
  });
  it('leaves softly, slows down for longer than it speeds up, and never jerks', () => {
    const speed = changes(path);
    expect(path[1]).toBeLessThan(0.005);
    expect(speed.indexOf(Math.max(...speed)) / speed.length).toBeLessThan(0.45);
    changes([0, ...speed, 0]).forEach((a) => expect(Math.abs(a)).toBeLessThan(0.02));
  });
});

describe('the camera', () => {
  const full = FULL_VIEW(page);
  const near: View = { zoom: 1.6, cx: 520, cy: 330 };

  it('zooms around one still point, by the same ratio each step', () => {
    const still = { x: (near.cx * 1.6 - 720) / 0.6, y: (near.cy * 1.6 - 405) / 0.6 };
    const seen = (v: View) => [(still.x - v.cx) * v.zoom, (still.y - v.cy) * v.zoom];
    frames(20, (p) => seen(mixView(full, near, p)).forEach((x, i) => expect(x).toBeCloseTo(seen(full)[i]!, 3)));
    const zooms = frames(4, (p) => mixView(full, near, p).zoom);
    zooms.slice(2).forEach((z, i) => expect(z / zooms[i + 1]!).toBeCloseTo(zooms[1]!, 6));
  });
  it('takes more time for a bigger move', () => expect(cameraMoveMs(full, near, page)).toBeGreaterThan(cameraMoveMs(full, { ...near, zoom: 1.1 }, page)));
  it('never shows anything outside the page', () => expect(viewRect(fitView({ focus: { x: 0, y: 0, w: 60, h: 30 }, zoom: 2, viewport: page }), page)).toEqual({ x: 0, y: 0, w: 720, h: 405 }));
  it('gives up some zoom to keep the whole result visible', () => {
    const dialog = { x: 300, y: 80, w: 840, h: 600 };
    const view = fitView({ focus: { x: 1200, y: 20, w: 120, h: 36 }, keep: dialog, zoom: 2, viewport: page });
    expect(contains(viewRect(view, page), dialog)).toBe(true);
  });
});

it('shows a dialog whole, with its open list too, unless that costs too much zoom', () => {
  const dialog = { x: 400, y: 171, w: 480, h: 378 };
  const shot = (focus: { x: number; y: number; w: number; h: number }) => viewRect(fitView({ focus, within: dialog, zoom: 1.4, viewport: { width: 1280, height: 720 } }), { width: 1280, height: 720 });
  expect(contains(shot({ x: 430, y: 400, w: 200, h: 46 }), dialog)).toBe(true);
  const list = { x: 430, y: 374, w: 200, h: 300 };
  expect([contains(shot(list), list), contains(shot(list), dialog)]).toEqual([true, true]);
  const far = { x: 1040, y: 690, w: 200, h: 20 };
  expect([contains(shot(far), far), shot(far).w]).toEqual([true, 1280 / 1.4]);
});

it('rests the cursor on the button, under its words', () => {
  const button = { x: 45, y: 600, w: 130, h: 44 };
  const p = restPoint(button);
  expect(containsPoint(button, p)).toBe(true);
  expect(containsPoint({ ...button, y: button.y + 13, h: 18 }, p)).toBe(false);
});

it('puts a note where it covers nothing, or nowhere at all', () => {
  const [target, visible, above] = [{ x: 600, y: 400, w: 120, h: 40 }, { x: 0, y: 0, w: 1440, h: 810 }, { x: 500, y: 300, w: 320, h: 80 }];
  const spot = placeCallout({ target, size: { w: 260, h: 60 }, visible, avoid: [above] })!;
  expect([target, above].some((r) => intersects(r, spot))).toBe(false);
  expect(placeCallout({ target, size: { w: 260, h: 60 }, visible, avoid: [visible] })).toBeNull();
});

it('opens a drawn list above its field when there is no room below', () => {
  const low = { x: 500, y: 760, w: 300, h: 38 };
  const { menu } = selectMenuLayout(low, 8, page);
  expect(menu.y + menu.h).toBeLessThanOrEqual(low.y);
});

it('stands the screen on the other side for a language that reads from the right', () => {
  const frame = film().scenes.find((s) => s.kind === 'question')!.from + 20;
  const [ltr, rtl] = [poseAt(film({ dir: 'ltr' }), frame), poseAt(film({ dir: 'rtl' }), frame)];
  expect(rtl.x).toBeCloseTo(1920 - ltr.x);
  expect(rtl.scale).toBe(ltr.scale);
});

it('splits a sentence at its punctuation, not inside a price', () =>
  expect(phrasesOf('The order is in, for 1,850.50 pounds. Done? Next: the frame')).toEqual(['The order is in,', 'for 1,850.50 pounds.', 'Done?', 'Next:', 'the frame']));

it.each([
  ['\u0627\u0644\u0643\u0648\u062f LMH-2045-BLK \u0647\u0646\u0627', ['LMH-2045-BLK']],
  ['\u0627\u0644\u0633\u0639\u0631 1,250 \u0628\u0639\u062f 10%', ['1,250', '10%']],
])('keeps codes and prices readable inside a right-to-left sentence', (text, expected) => {
  expect(splitBidi(text).filter((p) => p.ltr).map((p) => p.text)).toEqual(expected);
  expect(splitBidi(text).map((p) => p.text).join('')).toBe(text);
});
