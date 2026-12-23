import type { View } from '../../schema';
import type { Page } from './geometry';

/**
 * The motion language of every film, in one file.
 * Each function takes a time and returns a place, with no saved state, so any frame can be drawn alone and always looks the same.
 */
type Point = { x: number; y: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

const GLIDE = 10;
const rise4 = (x: number) => 1 - Math.exp(-x) * (1 + x + (x * x) / 2 + (x * x * x) / 6);
const GLIDE_END = rise4(GLIDE);

/**
 * Camera and cursor: start from full rest, pick up speed gently, and take their time to stop. It behaves like a damped
 * spring in four stages, so there is no bounce at the end and no jerk at the start.
 */
export const glide = (p: number): number => (p >= 1 ? 1 : p <= 0 ? 0 : rise4(p * GLIDE) / GLIDE_END);

/** Words and menus appearing: they start at once and settle, because the eye is already waiting for them. */
export const appear = (frame: number, from: number, duration: number): number => 1 - (1 - clamp((frame - from) / duration, 0, 1)) ** 3;

/** Fades out over the last `duration` frames before `end`. */
export const vanish = (frame: number, end: number, duration: number): number => 1 - clamp((frame - (end - duration)) / duration, 0, 1) ** 2;

/**
 * The zoom grows by the same ratio every moment, around one point that stays still on screen. Mixing zoom and position
 * separately makes the target slide away and come back, which is what makes a camera look mechanical.
 */
export const mixView = (a: View, b: View, p: number): View => {
  const ratio = b.zoom / a.zoom;
  const zoom = a.zoom * ratio ** p;
  const along = Math.abs(Math.log(ratio)) < 1e-4 ? p : (1 / a.zoom - 1 / zoom) / (1 / a.zoom - 1 / b.zoom);
  return { zoom, cx: mix(a.cx, b.cx, along), cy: mix(a.cy, b.cy, along) };
};

/** A big move takes longer than a small one. One duration for everything makes the camera feel like a machine. */
export const cameraMoveMs = (a: View, b: View, page: Page): number => {
  const pan = (Math.hypot(b.cx - a.cx, b.cy - a.cy) * (a.zoom + b.zoom)) / 2 / page.width;
  return Math.round(clamp(700 + 1950 * (Math.abs(Math.log(b.zoom / a.zoom)) / 2 + pan), 900, 2400));
};

/** Fitts's law: reaching something far or small takes longer, like a real hand. */
export const cursorMoveMs = (distance: number, targetSize: number): number =>
  Math.round(clamp(250 + 150 * Math.log2(distance / Math.max(targetSize, 8) + 1), 400, 1100));

const MAX_BEND = 36;

/** A slight upward arc. A hand does not follow a ruler. `p` here has already been through `glide`. */
export const cursorPath = (from: Point, to: Point, p: number): Point => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return to;
  const up = dx > 0 ? 1 : -1;
  const bend = Math.min(MAX_BEND, distance * 0.05) * Math.sin(Math.PI * p) * up;
  return { x: mix(from.x, to.x, p) + (dy / distance) * bend, y: mix(from.y, to.y, p) - (dx / distance) * bend };
};
