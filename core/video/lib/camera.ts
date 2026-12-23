import type { Timeline, View } from '../../schema';
import { FULL_VIEW } from './geometry';
import { cursorPath, glide, mixView } from './motion';

export const viewAt = (t: Pick<Timeline, 'camera' | 'viewport'>, frame: number): View => {
  const i = t.camera.findLastIndex((m) => m.from <= frame);
  const move = t.camera[i];
  if (!move) return FULL_VIEW(t.viewport);
  const from = t.camera[i - 1]?.view ?? FULL_VIEW(t.viewport);
  return mixView(from, move.view, glide((frame - move.from) / move.duration));
};

export const cursorAt = (t: Pick<Timeline, 'cursor' | 'viewport'>, frame: number): { x: number; y: number } => {
  const move = t.cursor.findLast((m) => m.from <= frame);
  if (!move) {
    const first = t.cursor[0];
    return first ? { x: first.fromX, y: first.fromY } : { x: t.viewport.width / 2, y: t.viewport.height / 2 };
  }
  return cursorPath({ x: move.fromX, y: move.fromY }, { x: move.toX, y: move.toY }, glide((frame - move.from) / move.duration));
};
