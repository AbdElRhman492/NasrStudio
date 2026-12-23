import type React from 'react';

export type Logo = { file: string; width: number; height: number; alt: string };
export type FontFile = { family: string; weight: string; file: string };

/** Everything that belongs to one product comes in through here. `core/` does not know the name of any app. */
export type Theme = {
  colors: {
    accent: string; accentWash: string; accentInk: string; onAccent: string;
    canvas: string; surface: string; border: string;
    text: string; textSecondary: string;
    success: string; successWash: string; successInk: string;
    warningWash: string; warningInk: string;
  };
  /** The stage the app's screen stands on, the words on top of it, and the `line` that draws frames and progress. `light` decides how shadows and buttons are drawn. */
  stage: { light: boolean; top: string; deep: string; glow: string; ink: string; inkSoft: string; line: string };
  /** Corner radius, in CSS pixels of the app. */
  radius: number;
  /** `latin` is for codes, numbers and Latin words inside a right-to-left sentence. */
  fonts: { main: string; latin: string; code: string; files: FontFile[] };
  logo?: Logo;
  mark?: Logo;
  /** The small stars, dots and the dashed way in the opening and the ending. */
  signs: boolean;
};

/** The few words the film adds by itself. Translate them in `project.json`. */
export const DEFAULT_STRINGS = {
  next: 'Next episode',
  done: 'Done. The result is right there.',
  step: 'Step {n} of {total}',
  draft: 'Draft: sample screen',
};
export type Strings = typeof DEFAULT_STRINGS;

export type ProjectLook = { name: string; language: string; strings: Strings; theme: Theme };

export type IntroProps = { frame: number; duration: number };
export type BackgroundProps = { frame: number; chapters: { title: string; from: number; duration: number }[]; success: number };

/** `projects/<id>/video.tsx` may replace these two parts with its own. */
export type VideoParts = { Intro?: React.FC<IntroProps>; Background?: React.FC<BackgroundProps> };
