import React, { createContext, useContext, useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import type { FontFile, ProjectLook, Theme } from './project';

const LookContext = createContext<ProjectLook | null>(null);

export const useLook = (): ProjectLook => {
  const look = useContext(LookContext);
  if (!look) throw new Error('LookProvider is missing');
  return look;
};
export const useTheme = (): Theme => useLook().theme;

/**
 * How the big words are set. Inter is heavy and tight, as in the studio's own headline. An Arabic word is never pulled together,
 * because its letters are joined, and a font of the app's own keeps the weight every font has.
 */
export const headline = ({ fonts }: Theme, dir: 'ltr' | 'rtl'): React.CSSProperties => {
  if (dir === 'rtl') return { fontWeight: 600 };
  return fonts.main.startsWith('"Studio Inter"') ? { fontWeight: 740, letterSpacing: '-0.036em' } : { fontWeight: 600, letterSpacing: '-0.025em' };
};

const loadFonts = (files: FontFile[]) =>
  Promise.all(
    files.map(async ({ family, weight, file }) => {
      const face = new FontFace(family, `url(${staticFile(file)})`, { weight });
      await face.load().catch(() => { throw new Error(file); });
      document.fonts.add(face);
    }),
  );

/**
 * Nothing is drawn before the fonts are in. If one is missing the render stops, because the system would quietly
 * use another font that looks almost right, and nobody would notice.
 */
export const LookProvider: React.FC<{ look: ProjectLook; children: React.ReactNode }> = ({ look, children }) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading fonts'));

  useEffect(() => {
    loadFonts(look.theme.fonts.files)
      .then(() => {
        setReady(true);
        continueRender(handle);
      })
      .catch((err: Error) => cancelRender(new Error(`This font could not be loaded: ${err.message}`)));
  }, [handle, look]);

  return <LookContext.Provider value={look}>{ready ? children : null}</LookContext.Provider>;
};
