import React from 'react';
import { AbsoluteFill, Composition } from 'remotion';
import type { Timeline } from '../schema';
import { Episode } from './Episode';
import { EPISODE_ID } from './ids';
import { HEIGHT, WIDTH } from './layout';
import { FPS } from './lib/timing';
import type { ProjectLook, VideoParts } from './project';
import { LookProvider } from './theme';

export type StudioProps = { look: ProjectLook | null; timeline: Timeline | null };

/** The look and the timeline arrive as data. Only a project's own `video.tsx` arrives as code. */
export const createRoot = (parts: VideoParts = {}): React.FC => {
  const EpisodeVideo: React.FC<StudioProps> = ({ look, timeline }) => {
    if (!look || !timeline) return null;
    const { colors, fonts } = look.theme;
    return (
      <LookProvider look={look}>
        <AbsoluteFill lang={look.language} dir={timeline.dir} style={{ background: colors.canvas, fontFamily: fonts.main, color: colors.text, fontVariantNumeric: 'tabular-nums' }}>
          <Episode timeline={timeline} parts={parts} />
        </AbsoluteFill>
      </LookProvider>
    );
  };
  const defaultProps: StudioProps = { look: null, timeline: null };
  return () => (
    <Composition
      id={EPISODE_ID} component={EpisodeVideo} durationInFrames={1} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={defaultProps}
      calculateMetadata={({ props }) => ({ durationInFrames: props.timeline?.durationInFrames ?? 1 })}
    />
  );
};
