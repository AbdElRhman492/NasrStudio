# NasrStudio, for coding agents

NasrStudio turns an existing app into finished training videos. You study the app's code and write files. The studio checks what you wrote, films the real app and renders the video.

To do the whole job, follow `prompts/00-run-everything.md`. For one part of it, open the matching file in `prompts/`.

## Rules

1. **The app being filmed is read only.** Never change a file in it, and never start, migrate, seed or reset it without a clear yes. Your files go in `projects/<id>/` and `episodes/<id>/`.
2. **Never film a live system.** The studio presses real buttons. It only opens this computer and the hosts in `testHosts`. Never add a production host there, and never go around the check.
3. **Nothing is made up.** Steps, rules and names come from the code or from the running app. What you cannot prove is an open question.
4. **Secrets stay in `.env`.** Do not open it, print it, or ask for its contents. Use the names of the variables.
5. **People approve, not agents.** `pnpm studio approve` takes the name and the words of a person who really said yes.
6. **Never spend without a number.** `--spend` takes a limit the person gave you for this episode.
7. **A failing check is information.** Fix the cause. Do not weaken the check, delete the evidence, or edit the files the studio writes (`events.json`, `timeline*.json`, `progress.json`).
8. **Report faults in the app.** Do not hide them with a clever script.
9. **Do not publish or upload anything.**
10. **Keep to what the studio is for:** teaching people how to use software. The author asks that it is never used for music, songs, or anything forbidden (haram). If a request goes that way, say so and stop. The full words are in `README.md`, under "What it is for, and what it is not for".

## Where things are

| Path | What it is |
|---|---|
| `projects/<id>/project.json` | How to open, sign in to and reset one app |
| `projects/<id>/theme.json` | Its colors, fonts and logo. It starts with the studio's own look, and this is the file to change |
| `projects/<id>/study/` | What was learned from its code, with evidence |
| `projects/<id>/plan.json` | Series and episodes |
| `projects/<id>/voice/` | Voices, pronunciation, and speech that was already made |
| `episodes/<id>/direction.md` | How the film moves and what it looks at. You write it before the script |
| `episodes/<id>/scenario.json` | One script. With the direction, the only files of an episode you write |
| `episodes/<id>/storyboard/` | The film as pictures, for a person to say yes to before anything is recorded |
| `episodes/<id>/progress.json` | Which stages are finished, and who approved what |
| `releases/` | Finished videos with subtitles |
| `status/index.html` | Every episode on one page |
| `schemas/` | The exact format of every file you write |
| `core/` | The engine. No app is mentioned in it, and none should be |

## Commands

`pnpm studio` prints all of them. The checks, in the order you need them:

```bash
pnpm studio doctor
pnpm studio check -p <id>
pnpm studio study -p <id>
pnpm studio theme -p <id>
pnpm studio plan -p <id>
pnpm studio rehearse <episode>
pnpm studio storyboard <episode>
pnpm studio episode <episode>
pnpm studio stale -p <id>
```

Record and render one episode at a time. Both need a lot of memory. The first render on a computer also measures how to draw films fastest there, so run nothing heavy beside it.

## If you change the engine

- `pnpm check` runs the type check and the tests. Both have to pass.
- Formats live in `core/schema`, `core/project/schema.ts`, `core/project/theme.ts`, `core/study/schema.ts` and `core/voice/voices.ts`. After changing one, run `pnpm schemas` and update its page in `docs/`.
- Films depend only on the frame number: no clocks, no randomness, no network, no CSS animations.
- Error messages say what is wrong and what to do about it.
