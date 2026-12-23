import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { Segment, Timeline } from '../../schema';
import { BAND, CAPTION } from '../layout';
import { proofShownAt } from '../lib/effects';
import { appear, vanish } from '../lib/motion';
import { ENTER_BEFORE, poseAt } from '../lib/pose';
import type { VideoParts } from '../project';
import { useLook, useTheme } from '../theme';
import { AnimatedCallout } from './AnimatedCallout';
import { Background } from './Background';
import { CameraZoom } from './CameraZoom';
import { Caption, SuccessTick } from './Caption';
import { ClickRipple } from './ClickRipple';
import { Mark } from './Logo';
import { Progress } from './Progress';
import { ScreenSource } from './ScreenSource';
import { SelectMenu } from './SelectMenu';
import { Signs } from './Signs';
import { SmartCursor } from './SmartCursor';
import { Spotlight } from './Spotlight';
import { Stage } from './Stage';

const BAND_IN_FRAMES = 14;

/** The first picture of the recording is shown during the question, and the last one stays for the ending, so the screen itself is never cut. */
const wholeFilm = (t: Timeline): Segment[] => {
  const [first, last] = [t.segments[0]!, t.segments.at(-1)!];
  const bodyEnd = last.from + last.duration;
  const lastMs = last.srcMs + (last.duration / t.fps) * 1000 * last.rate;
  const question = t.scenes.find((s) => s.kind === 'question');
  const from = question ? Math.max(0, question.from - ENTER_BEFORE) : first.from;
  return [
    ...(from < first.from ? [{ from, duration: first.from - from, srcMs: first.srcMs, rate: 0 }] : []),
    ...t.segments,
    ...(bodyEnd < t.durationInFrames ? [{ from: bodyEnd, duration: t.durationInFrames - bodyEnd, srcMs: lastMs, rate: 0 }] : []),
  ];
};

const Band: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { theme: { colors }, strings } = useLook();
  const work = timeline.scenes.filter((s) => s.kind === 'step' || s.kind === 'proof');
  const [from, end] = [work[0]!.from, work.at(-1)!.from + work.at(-1)!.duration];
  const scene = work.findLast((s) => s.from <= frame);
  if (!scene || frame >= end) return null;
  const caption = timeline.captions.find((c) => c.sceneId === scene.id)!;
  const p = Math.min(appear(frame, from, BAND_IN_FRAMES), vanish(frame, end, 8));
  const enter = appear(frame, scene.from, 12);
  const proof = scene.kind === 'proof';
  return (
    <AbsoluteFill
      dir={timeline.dir}
      style={{ top: BAND.y, height: BAND.h, padding: `0 ${BAND.side}px`, display: 'grid', gridTemplateColumns: `${BAND.column}px 1fr ${BAND.column}px`, alignItems: 'center', opacity: p, translate: `0 ${(1 - p) * 26}px` }}
    >
      <div style={{ justifySelf: 'start' }}><Progress timeline={timeline} frame={frame} /></div>
      <div
        style={{
          justifySelf: 'center', display: 'flex', alignItems: 'center', gap: 30, opacity: Math.min(enter, vanish(frame, scene.from + scene.duration, 5)),
          filter: enter < 1 ? `blur(${(1 - enter) * 9}px)` : undefined, translate: `0 ${(1 - enter) * 12}px`,
        }}
      >
        {proof ? <SuccessTick frame={frame - proofShownAt(timeline)} /> : null}
        <Caption text={caption.text} litAt={caption.litAt} frame={frame} width={CAPTION.width - (proof ? 124 : 0)} />
      </div>
      <div style={{ justifySelf: 'end' }}>
        {timeline.draft ? (
          <div style={{ fontSize: 24, fontWeight: 500, lineHeight: 1.4, textAlign: 'center', color: colors.warningInk, background: colors.warningWash, borderRadius: 10, padding: '8px 14px' }}>
            {strings.draft}
          </div>
        ) : <Mark box={{ w: 190, h: 84 }} />}
      </div>
    </AbsoluteFill>
  );
};

/**
 * The stage, then the words of the opening and the ending (`children`), then the screen, with the caption under it. The screen is one and
 * the same from the question to the end. Only its place changes, and it passes in front of the words as it comes closer.
 */
export const TutorialLayout: React.FC<{ timeline: Timeline; frame: number; parts: VideoParts; children: React.ReactNode }> = ({ timeline, frame, parts, children }) => {
  const segments = wholeFilm(timeline);
  const film = { ...timeline, segments };
  const shown = proofShownAt(timeline);
  const success = timeline.scenes.some((s) => s.kind === 'proof') ? appear(frame, shown + 4, 24) : 0;
  const { signs } = useTheme();
  const Behind = parts.Background ?? Background;
  return (
    <>
      <Behind chapters={timeline.chapters} frame={frame} success={success} />
      {signs && !parts.Background ? <Signs timeline={timeline} frame={frame} /> : null}
      {children}
      {frame >= segments[0]!.from ? (
        <Stage pose={poseAt(timeline, frame)} success={success}>
          <CameraZoom timeline={film} frame={frame}>
            <ScreenSource timeline={film} frame={frame} />
            <SelectMenu timeline={film} frame={frame} />
            <Spotlight timeline={film} frame={frame} />
            <AnimatedCallout timeline={film} frame={frame} />
            <ClickRipple timeline={film} frame={frame} />
            <SmartCursor timeline={film} frame={frame} />
          </CameraZoom>
        </Stage>
      ) : null}
      <Band timeline={timeline} frame={frame} />
    </>
  );
};
