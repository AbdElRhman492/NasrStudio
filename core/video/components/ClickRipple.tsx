import React from 'react';
import type { Timeline } from '../../schema';
import { appear } from '../lib/motion';
import { RIPPLE_MS, msToFrames } from '../lib/timing';
import { useTheme } from '../theme';

/** Starts on the very frame of the press, not after it. Two rings, one behind the other. */
export const ClickRipple: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { colors } = useTheme();
  const length = msToFrames(RIPPLE_MS);
  const click = timeline.clicks.find((c) => c.ripple && frame >= c.frame && frame < c.frame + length);
  if (!click) return null;
  const p = (frame - click.frame) / length;
  const ring = (reach: number, width: number, fill: number) => {
    const r = 8 + reach * appear(frame, click.frame, length);
    return (
      <div
        style={{
          position: 'absolute', left: click.x - r, top: click.y - r, width: r * 2, height: r * 2, borderRadius: '50%', boxSizing: 'border-box',
          border: `${width}px solid ${colors.accent}`, background: `color-mix(in srgb, ${colors.accent} ${fill}%, transparent)`, opacity: (1 - p) ** 1.5,
        }}
      />
    );
  };
  return <>{ring(24, 3, 24)}{ring(40, 1.5, 0)}</>;
};
