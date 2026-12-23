import React from 'react';
import { AbsoluteFill } from 'remotion';
import { STAGE } from '../layout';
import type { Pose } from '../lib/pose';
import { useTheme } from '../theme';

const RIM = 9;

/** The app's screen stands on the stage inside a glass rim. `success` turns the rim into the success color when the result is right. */
export const Stage: React.FC<{ pose: Pose; success: number; children: React.ReactNode }> = ({ pose, success, children }) => {
  const { colors, stage } = useTheme();
  if (pose.shown === 0) return null;
  const flat = pose.scale === 1 && pose.turn === 0 && pose.tilt === 0;
  const [dx, dy] = [pose.x - (STAGE.x + STAGE.w / 2), pose.y - (STAGE.y + STAGE.h / 2)];
  const rim = `color-mix(in srgb, ${colors.success} ${success * 85}%, ${stage.light ? `color-mix(in srgb, ${stage.line} 14%, transparent)` : 'rgba(255,255,255,.16)'})`;
  // On white, a shadow in the brand's own ink looks clean where black looks dirty.
  const shade = (strength: number) => (stage.light ? `color-mix(in srgb, ${colors.accentInk} ${strength * 0.45}%, transparent)` : `rgba(0,0,0,${strength / 100})`);
  return (
    <AbsoluteFill dir="ltr" style={{ perspective: flat ? undefined : 2100, opacity: pose.shown }}>
      <div
        style={{
          position: 'absolute', left: STAGE.x, top: STAGE.y, width: STAGE.w, height: STAGE.h,
          transform: flat ? undefined : `translate(${dx}px, ${dy}px) rotateX(${pose.tilt}deg) rotateY(${pose.turn}deg) scale(${pose.scale})`,
          borderRadius: STAGE.radius, background: colors.surface,
          boxShadow: `0 0 0 ${RIM}px ${rim}, 0 0 ${90 * success}px ${24 * success}px color-mix(in srgb, ${colors.success} ${stage.light ? 32 : 60}%, transparent), 0 44px 110px ${shade(55)}, 0 10px 28px ${shade(35)}`,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: STAGE.radius }}>{children}</div>
      </div>
    </AbsoluteFill>
  );
};
