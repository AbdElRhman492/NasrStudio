import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import { glide } from '../lib/motion';
import type { BackgroundProps } from '../project';
import { useTheme } from '../theme';

const GRAIN = 160;
const GLOW_FRAMES = 75;
/** Where the light stands in each chapter, as a share of the picture. It moves with the chapter, so the eye feels that something new began. */
const GLOWS = [[0.78, -0.06], [0.2, 0.02], [0.92, 0.52], [0.1, 0.62], [0.6, -0.08]] as const;

/** A faint, still grain. Without it a soft gradient turns into visible stripes once the film is compressed. */
const grainTile = (light: boolean): string => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRAIN;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(GRAIN, GRAIN);
  let s = 11;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    img.data.set(light ? [0, 0, 0, (s >> 16) % 5] : [255, 255, 255, (s >> 16) % 13], i);
  }
  ctx.putImageData(img, 0, 0);
  return `url(${canvas.toDataURL()})`;
};

const glowAt = (chapters: BackgroundProps['chapters'], frame: number): { x: number; y: number } => {
  const i = chapters.findLastIndex((c) => c.from <= frame);
  const spot = (n: number) => GLOWS[((n % GLOWS.length) + GLOWS.length) % GLOWS.length]!;
  const p = i <= 0 ? 1 : glide((frame - chapters[i]!.from) / GLOW_FRAMES);
  const [a, b] = [spot(Math.max(0, i - 1)), spot(Math.max(0, i))];
  return { x: a[0] + (b[0] - a[0]) * p, y: a[1] + (b[1] - a[1]) * p };
};

/** The stage: white with a breath of the brand color, or a dark color of the app's own. A quiet light moves over it with the chapters. */
export const Background: React.FC<BackgroundProps> = ({ chapters, frame, success }) => {
  const { stage, colors } = useTheme();
  const grain = useMemo(() => grainTile(stage.light), [stage.light]);
  const glow = glowAt(chapters, frame);
  return (
    <AbsoluteFill dir="ltr" style={{ background: `linear-gradient(180deg, ${stage.top}, ${stage.deep} 88%)`, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: `radial-gradient(1150px 820px at ${glow.x * 100}% ${glow.y * 100}%, color-mix(in srgb, ${stage.glow} 78%, transparent), transparent 100%)` }} />
      <AbsoluteFill style={{ opacity: success, background: `radial-gradient(1500px 420px at 50% 100%, color-mix(in srgb, ${colors.success} ${stage.light ? 15 : 48}%, transparent), transparent 100%)` }} />
      <AbsoluteFill style={{ backgroundImage: grain, backgroundSize: GRAIN }} />
    </AbsoluteFill>
  );
};
