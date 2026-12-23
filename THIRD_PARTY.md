# Third-party software and files

The code of NasrStudio is under the MIT license in `LICENSE`. It builds on work with its own terms.

## Remotion

NasrStudio draws its films with [Remotion](https://www.remotion.dev), which is **not** under the MIT license. When this was written, it was free for individuals, for non-profit organizations, for companies with up to 3 employees, and for evaluation. Larger companies need a company license.

This is a summary and not legal advice. Read the current terms at [remotion.dev/license](https://www.remotion.dev/docs/license) before you use NasrStudio in a company. You are responsible for your own license.

## Included in this repository

| File | From | License |
|---|---|---|
| `core/fonts/Inter-Latin-Variable.woff2` | [Inter](https://github.com/rsms/inter) | SIL Open Font License 1.1, `core/fonts/OFL-Inter.txt` |
| `core/fonts/JetBrains-Mono-Latin-Variable.woff2` | [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | SIL Open Font License 1.1, `core/fonts/OFL-JetBrains-Mono.txt` |
| `core/fonts/IBM-Plex-Sans-Arabic-*.ttf` | [IBM Plex](https://github.com/IBM/plex) | SIL Open Font License 1.1, `core/fonts/OFL-IBM-Plex-Sans-Arabic.txt` |
| `core/sound/source/` | See `core/sound/SOURCES.md` | CC0 |

## Installed with pnpm

Playwright (Apache 2.0), React, Zod, tsx, cross-spawn, Vitest and the ElevenLabs SDK (MIT), TypeScript (Apache 2.0), and what they depend on. `pnpm licenses list` prints all of them.

## Installed by you

ffmpeg, under the LGPL or GPL depending on how it was built. NasrStudio calls it as a separate program.

ElevenLabs is a paid service with its own terms, also for how you may use the speech it makes. The same goes for any other voice you connect.
