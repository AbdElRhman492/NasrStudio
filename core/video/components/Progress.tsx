import React from 'react';
import type { Timeline } from '../../schema';
import { BAND } from '../layout';
import { appear } from '../lib/motion';
import { useLook, useTheme } from '../theme';
import { Words } from './Words';

type Part = { title: string; from: number; duration: number };

/** With chapters: one piece for each. Without them: one piece for each scene, and the count in words. */
const partsOf = (t: Timeline, step: string): Part[] => {
  if (t.chapters.length > 0) return t.chapters;
  const work = t.scenes.filter((s) => s.kind === 'step');
  return work.map((s, i) => ({ title: step.replace('{n}', String(i + 1)).replace('{total}', String(work.length)), from: s.from, duration: s.duration }));
};

export const Progress: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { stage } = useTheme();
  const parts = partsOf(timeline, useLook().strings.step);
  const i = parts.findLastIndex((c) => c.from <= frame);
  const now = parts[i];
  if (!now) return null;
  const p = appear(frame, now.from, 16);
  const rise = timeline.chapters.length > 0 ? p : 1;
  return (
    <div style={{ width: BAND.column - 40 }}>
      <div style={{ fontSize: 29, fontWeight: 600, lineHeight: 1.3, color: stage.ink, opacity: rise, filter: rise < 1 ? `blur(${(1 - rise) * 8}px)` : undefined, textWrap: 'balance' }}>
        <Words text={now.title} inline />
      </div>
      <div style={{ display: 'flex', gap: 7, marginTop: 14 }}>
        {parts.map((c) => {
          const done = Math.min(1, Math.max(0, (frame - c.from) / c.duration));
          return (
            <div key={c.from} style={{ flex: 1, height: 6, borderRadius: 3, background: `color-mix(in srgb, ${stage.line} 20%, transparent)`, overflow: 'hidden' }}>
              <div style={{ width: `${done * 100}%`, height: '100%', borderRadius: 3, background: stage.line }} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
