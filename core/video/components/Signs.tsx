import React from 'react';
import type { Timeline } from '../../schema';
import { HEIGHT, WIDTH } from '../layout';
import { appear, glide, vanish } from '../lib/motion';
import { INTRO_FOCUS_FRAME } from '../lib/timing';
import { useTheme } from '../theme';

const star = (x: number, y: number, r: number): string => {
  const waist = r * 0.17;
  return `M${x} ${y - r}Q${x + waist} ${y - waist} ${x + r} ${y}Q${x + waist} ${y + waist} ${x} ${y + r}Q${x - waist} ${y + waist} ${x - r} ${y}Q${x - waist} ${y - waist} ${x} ${y - r}Z`;
};
const plus = (x: number, y: number, r: number): string => `M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`;

/** Drawn for reading from left to right, and mirrored for the other way. They stay clear of the words and of the screen. */
const FLOATING = [
  { path: star(196, 150, 25), pace: 71, reach: 7 },
  { path: plus(130, 104, 11), pace: 89, reach: 5 },
  { path: star(1764, 124, 20), pace: 97, reach: 6 },
  { path: plus(1010, 118, 11), pace: 83, reach: 5 },
];
const DOTS = Array.from({ length: 15 }, (_, i) => ({ x: 1716 + (i % 5) * 24, y: 912 + Math.floor(i / 5) * 24 }));
/** From the question to the screen it is about, with one loop on the way. */
const WAY = 'M560 950C660 986 772 982 838 936C884 904 878 850 836 850C794 850 790 906 834 936C910 986 1032 966 1112 898';
const WAY_HEAD = 'M1068 900L1114 896L1106 942';
const WAY_FRAMES = 40;

/** The small signs of the studio's identity. They belong to the opening and the ending, and they are gone while somebody follows the steps. */
export const Signs: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { stage } = useTheme();
  const { scenes, dir } = timeline;
  const work = scenes.find((s) => s.kind === 'step' || s.kind === 'proof');
  const question = scenes.find((s) => s.kind === 'question');
  const outro = scenes.find((s) => s.kind === 'outro');
  const opening = Math.min(appear(frame, INTRO_FOCUS_FRAME, 24), vanish(frame, work?.from ?? Infinity, 16));
  const shown = Math.max(opening, outro ? appear(frame, outro.from + 10, 24) : 0);
  const way = question && opening > 0 ? glide((frame - question.from - 12) / WAY_FRAMES) : 0;
  if (shown <= 0) return null;
  return (
    <svg width={WIDTH} height={HEIGHT} fill="none" stroke={stage.line} strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', opacity: shown * 0.42, scale: dir === 'rtl' ? '-1 1' : undefined }}>
      {FLOATING.map(({ path, pace, reach }) => <path key={path} d={path} strokeWidth={3.5} transform={`translate(0 ${Math.sin(frame / pace) * reach})`} />)}
      {DOTS.map(({ x, y }) => <circle key={`${x} ${y}`} cx={x} cy={y} r={3} fill={stage.line} stroke="none" opacity={0.75} />)}
      {way > 0 ? (
        <>
          <mask id="way" maskUnits="userSpaceOnUse" x={0} y={0} width={WIDTH} height={HEIGHT}><path d={WAY} pathLength={1} stroke="#fff" strokeWidth={9} strokeLinecap="butt" strokeDasharray="1 1" strokeDashoffset={1 - way} /></mask>
          <path d={WAY} strokeWidth={4} strokeDasharray="13 13" mask="url(#way)" />
          <path d={WAY_HEAD} strokeWidth={4} opacity={Math.max(0, way * 10 - 9)} />
        </>
      ) : null}
    </svg>
  );
};
