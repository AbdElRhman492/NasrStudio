import React from 'react';
import { Freeze, Img, Sequence, staticFile } from 'remotion';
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

/** The page as the rehearsal last saw it. Only a storyboard is drawn like this: between two pictures nothing moves. */
const PictureScreen: React.FC<{ timeline: Timeline; pictures: { file: string; atMs: number }[]; srcMs: number }> = ({ timeline, pictures, srcMs }) => {
  const { width, height } = timeline.viewport;
  const { file } = pictures.findLast((p) => p.atMs <= srcMs) ?? pictures[0]!;
  return <Img src={staticFile(file)} style={{ position: 'absolute', left: 0, top: 0, width, height }} />;
};

export const ScreenSource: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { screen } = timeline;
  if (screen.kind === 'video') return <VideoScreen timeline={timeline} />;
  const srcMs = sourceMsAt(frame, timeline.segments);
  return screen.kind === 'pictures' ? <PictureScreen timeline={timeline} pictures={screen.pictures} srcMs={srcMs} /> : <SampleScreen timeline={timeline} srcMs={srcMs} />;
};
