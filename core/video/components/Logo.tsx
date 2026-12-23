import React from 'react';
import { Img, staticFile } from 'remotion';
import type { Logo as LogoFile } from '../project';
import { useLook } from '../theme';
import { Words } from './Words';

/** The project's own logo file, exactly as it is. Motion may reveal it or hide it, and never changes its shape. */
const Picture: React.FC<{ logo: LogoFile; box: { w: number; h: number } }> = ({ logo, box }) => {
  const scale = Math.min(box.w / logo.width, box.h / logo.height);
  return <Img src={staticFile(logo.file)} alt={logo.alt} style={{ display: 'block', width: logo.width * scale, height: logo.height * scale }} />;
};

/** Without a logo file, the name of the app is set in its own font. */
export const Wordmark: React.FC<{ box: { w: number; h: number } }> = ({ box }) => {
  const { theme, name } = useLook();
  if (theme.logo) return <Picture logo={theme.logo} box={box} />;
  const size = Math.min(box.h * 0.8, (box.w * 1.75) / Math.max(4, name.length));
  return <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.2, letterSpacing: theme.fonts.main.startsWith('"Studio Inter"') ? '-0.036em' : undefined, whiteSpace: 'nowrap', color: theme.stage.ink }}><Words text={name} inline /></div>;
};

/** The small one in the corner of the caption band. */
export const Mark: React.FC<{ box: { w: number; h: number } }> = ({ box }) => {
  const { theme } = useLook();
  if (theme.mark) return <Picture logo={theme.mark} box={box} />;
  return <div style={{ opacity: 0.85 }}><Wordmark box={{ w: box.w, h: box.h * 0.6 }} /></div>;
};
