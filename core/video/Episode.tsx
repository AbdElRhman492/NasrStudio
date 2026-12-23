import React from 'react';
import { Sequence, useCurrentFrame } from 'remotion';
import type { Timeline } from '../schema';
import { Intro } from './components/Intro';
import { OutroScene } from './components/OutroScene';
import { QuestionScene } from './components/QuestionScene';
import { TutorialLayout } from './components/TutorialLayout';
import type { VideoParts } from './project';

/** The stage and the screen are there for the whole film without a cut. Scenes are words that pass over them. */
export const Episode: React.FC<{ timeline: Timeline; parts: VideoParts }> = ({ timeline, parts }) => {
  const frame = useCurrentFrame();
  const Opening = parts.Intro ?? Intro;
  return (
    <TutorialLayout timeline={timeline} frame={frame} parts={parts}>
      {timeline.scenes.map((s) =>
        s.kind === 'step' || s.kind === 'proof' ? null : (
          <Sequence key={s.id} name={s.id} from={s.from} durationInFrames={s.duration}>
            {s.kind === 'intro' ? <Opening frame={frame - s.from} duration={s.duration} /> : null}
            {s.kind === 'question' ? <QuestionScene scene={s} dir={timeline.dir} frame={frame} /> : null}
            {s.kind === 'outro' ? <OutroScene scene={s} dir={timeline.dir} frame={frame} /> : null}
          </Sequence>
        ),
      )}
    </TutorialLayout>
  );
};
