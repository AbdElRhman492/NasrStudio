import React from 'react';
import type { Rect } from '../../schema';

/** The four corners of a viewfinder: the studio's own mark. They frame the logo, the target of a step, and the stage itself. */
export const cornerPath = ({ x, y, w, h }: Rect, arm: number, radius: number): string => {
  const a = Math.min(arm, w / 2, h / 2);
  const r = Math.min(radius, a);
  const [right, bottom] = [x + w, y + h];
  return [
    `M${x} ${y + a}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + a}`,
    `M${right - a} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}V${y + a}`,
    `M${right} ${bottom - a}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${right - a}`,
    `M${x + a} ${bottom}H${x + r}A${r} ${r} 0 0 1 ${x} ${bottom - r}V${bottom - a}`,
  ].join('');
};

export const Corners: React.FC<{ rect: Rect; arm: number; radius: number; width: number; color: string; opacity?: number }> = ({ rect, arm, radius, width, color, opacity = 1 }) => (
  <path d={cornerPath(rect, arm, radius)} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" opacity={opacity} />
);
