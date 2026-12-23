import React from 'react';
import { appear, vanish } from '../lib/motion';

/** The only way words appear: they rise a little while they come into view. The same rhythm in every scene. */
export const Appear: React.FC<{
  frame: number; delay?: number; duration?: number; rise?: number; end?: number; children: React.ReactNode; style?: React.CSSProperties;
}> = ({ frame, delay = 0, duration = 14, rise = 14, end, children, style }) => {
  const p = appear(frame, delay, duration);
  const out = end === undefined ? 1 : vanish(frame, end, 5);
  return <div style={{ ...style, opacity: Math.min(p, out), translate: `0 ${(1 - p) * rise}px` }}>{children}</div>;
};
