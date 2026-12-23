import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { Scene } from '../../schema';
import { WORDS } from '../layout';
import { useLook } from '../theme';
import { Appear } from './Appear';
import { LitText } from './LitText';
import { Wordmark } from './Logo';
import { Words } from './Words';

/** The screen is a card again, and the summary is written beside it as it is said. */
export const OutroScene: React.FC<{ scene: Extract<Scene, { kind: 'outro' }>; dir: 'ltr' | 'rtl'; frame: number }> = ({ scene, dir, frame }) => {
  const { theme: { stage }, strings } = useLook();
  const at = frame - scene.from;
  return (
    <AbsoluteFill dir={dir} style={{ justifyContent: 'center', gap: 44, paddingInlineStart: WORDS.side }}>
      {scene.summary ? (
        <div style={{ width: WORDS.width, fontSize: 62, fontWeight: 600, lineHeight: dir === 'rtl' ? 1.42 : 1.22, letterSpacing: dir === 'rtl' ? undefined : '-0.02em', color: stage.ink, textWrap: 'balance' }}>
          <LitText mode="focus" text={scene.summary} litAt={scene.litAt} frame={frame} />
        </div>
      ) : null}
      {scene.next ? (
        <Appear frame={at} delay={Math.floor(scene.duration * 0.55)} duration={20} style={{ width: WORDS.width, fontSize: 36, lineHeight: 1.5, color: stage.inkSoft }}>
          <div style={{ fontWeight: 600, color: stage.ink }}><Words text={strings.next} inline /></div>
          <Words text={scene.next} />
        </Appear>
      ) : null}
      <Appear frame={at} delay={Math.floor(scene.duration * 0.7)} duration={20} style={{ marginTop: 22 }}>
        <Wordmark box={{ w: 400, h: 96 }} />
      </Appear>
    </AbsoluteFill>
  );
};
