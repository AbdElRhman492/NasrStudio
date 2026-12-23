import React from 'react';
import { Freeze, Sequence, staticFile } from 'remotion';
import { Video } from '@remotion/media';
import type { Timeline } from '../../schema';
import { FPS, sourceMsAt } from '../lib/timing';
import { SampleScreen } from './SampleScreen';

export const SCREEN_FILE = 'screen.mp4';

const VideoScreen: React.FC<{ timeline: Timeline }> = ({ timeline }) => {
  const { width, height } = timeline.viewport;
  const src = staticFile(SCREEN_FILE);
  return timeline.segments.map((s) => {
    const trimBefore = Math.round((s.srcMs / 1000) * FPS);
    const video = <Video muted src={src} trimBefore={trimBefore} playbackRate={s.rate || 1} style={{ width, height }} />;
    return (
      <Sequence key={s.from} from={s.from} durationInFrames={s.duration} layout="none">
        {s.rate === 0 ? <Freeze frame={0}>{video}</Freeze> : video}
      </Sequence>
    );
  });
};

export const ScreenSource: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) =>
  timeline.screen.kind === 'video' ? <VideoScreen timeline={timeline} /> : <SampleScreen timeline={timeline} srcMs={sourceMsAt(frame, timeline.segments)} />;
