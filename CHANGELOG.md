# Changelog

## Not released yet

- Storyboards: every episode is shown as pictures, with the real screens, camera, captions and colors, and a person says yes to them before anything is recorded or paid for. `pnpm studio storyboard <episode>` draws one by itself
- A new prompt, `06b-direct.md`, and `/studio-direct`: the direction of an episode is written before its script
- `/studio` reads all the prompts before it starts
- A change of the camera, the effects or the theme now asks for a new yes, because the pictures are different. Episodes that are already filmed stay finished until something in them changes
- Films are drawn faster. The first film on each computer measures the processor and the graphics card, and every film after it uses the fastest way whose picture looks the same. If the card stops, the film is drawn without it. `STUDIO_GRAPHICS_CARD=off` in `.env` leaves the card alone
- The sheet of pictures in the checks takes less time
- The prompts and the guide say that an app needs a `reset` command before its first rehearsal, and what happens without one

## 0.1.0

The first public version.

- Study an app from its code, with evidence that is checked against the files
- Plan series and episodes that cover every feature
- Scripts without coordinates, rehearsed on the running app
- Recording in 4K, with a proof that the result was saved
- Films in 1080p that follow the colors, font and logo of the app, left to right and right to left, and wear the studio's own white and blue until you choose
- Silent films, films with sound effects, and films with speech from ElevenLabs, your own recordings or any program
- Runs on Windows, macOS and Linux, and `pnpm studio doctor` says what is missing on each
- Checks on the finished film, and a page that shows every episode
- Twelve prompts for coding agents, and the same as commands for Claude Code
- Fernhouse, an example app with one episode in English and one in Arabic
