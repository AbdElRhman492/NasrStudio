# The look

The studio has its own look: white, with one calm blue. A new project starts with it, and `projects/<id>/theme.json` is where you make it yours. One color is enough:

```json
{
  "$schema": "../../schemas/theme.schema.json",
  "accent": "#3D63EE"
}
```

From the accent the studio works out the stage behind your app, the glow, the words, the frames and the light. Everything you write yourself wins. Change your own project's file and leave `core/project/identity.ts` alone: that one belongs to the studio.

| Field | |
|---|---|
| `accent` | The color of your main button. Without it, the studio's blue |
| `stage` | The color behind the app's screen. Without it, white with a breath of the accent. With a dark color, like `#10204A`, the words on it turn white |
| `radius` | The corner radius of your cards, in pixels |
| `logo`, `mark` | Your full logo and your symbol, in the version for white backgrounds, or for dark ones if your `stage` is dark: `{ "file": "brand/logo.svg", "width": 320, "height": 64, "alt": "My App" }` |
| `fonts` | See below |
| `colors` | Single colors on top of the app: `accentWash`, `accentInk`, `onAccent`, `canvas`, `surface`, `border`, `text`, `textSecondary`, `success`, `successWash`, `successInk`, `warningWash`, `warningInk` |
| `stageColors` | Single colors of the stage: `top`, `deep`, `glow`, `ink`, `inkSoft`, and `line` for the frames and the progress |

Pictures go in `brand/`, and fonts in `fonts/`, both inside the project folder.

## See it

```bash
pnpm studio theme
```

It measures the contrast of every pair of colors that carries text, and draws six moments of a film on a sample page. No recording is needed.

## Fonts

The studio brings Inter, JetBrains Mono and IBM Plex Sans Arabic, all under the SIL Open Font License. To use your own:

```json
"fonts": {
  "main": "\"My Sans\"",
  "files": [
    { "family": "My Sans", "weight": "400", "file": "fonts/MySans-Regular.woff2" },
    { "family": "My Sans", "weight": "600", "file": "fonts/MySans-SemiBold.woff2" }
  ]
}
```

`main` is for all words. `latin` is for codes, numbers and Latin words inside a right-to-left sentence, and `code` is for monospaced text. Check that the license of a font allows its use in videos.

## Your own intro or background

`projects/<id>/video.tsx` can replace two parts with your own React components:

```tsx
import type { VideoParts } from '../../core/video/project';

const parts: VideoParts = {
  Intro: ({ frame, duration }) => null,
  Background: ({ frame, chapters, success }) => null,
};
export default parts;
```

Draw everything from `frame`. Clocks, random numbers and CSS animations look different in every render.
