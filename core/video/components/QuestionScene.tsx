import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { Scene } from '../../schema';
import { WORDS } from '../layout';
import { vanish } from '../lib/motion';
import { tokensOf } from '../lib/words';
import { useTheme } from '../theme';
import { LitText } from './LitText';

/** The question on the reading side, each word clearing as it is said. The screen we are going to work on waits on the other side. */
export const QuestionScene: React.FC<{ scene: Extract<Scene, { kind: 'question' }>; dir: 'ltr' | 'rtl'; frame: number }> = ({ scene, dir, frame }) => {
  const { stage } = useTheme();
  const out = vanish(frame, scene.from + scene.duration, 12);
  const n = tokensOf(scene.title).length;
  return (
    <AbsoluteFill dir={dir} style={{ justifyContent: 'center', gap: 36, paddingInlineStart: WORDS.side, opacity: out, translate: `${(1 - out) * (dir === 'rtl' ? 60 : -60)}px 0` }}>
      <div style={{ width: WORDS.width, fontSize: 84, fontWeight: 600, lineHeight: dir === 'rtl' ? 1.38 : 1.14, letterSpacing: dir === 'rtl' ? undefined : '-0.025em', color: stage.ink, textWrap: 'balance' }}>
        <LitText mode="focus" text={scene.title} litAt={scene.litAt.slice(0, n)} frame={frame} />
      </div>
      {scene.result ? (
        <div style={{ width: WORDS.width - 40, fontSize: 41, fontWeight: 500, lineHeight: 1.5, color: stage.inkSoft, textWrap: 'balance' }}>
          <LitText mode="focus" text={scene.result} litAt={scene.litAt.slice(n)} frame={frame} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
