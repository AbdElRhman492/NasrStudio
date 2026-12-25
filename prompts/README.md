# The prompts, in order

Each file here is a complete instruction for a coding agent: Claude Code, Codex, Cursor, Copilot, Gemini CLI, or any other that can read files and run commands. You do not paste them. You point at them.

Open your agent in the NasrStudio folder and say:

```text
Follow prompts/00-run-everything.md. My app is in ../my-app and runs at http://localhost:3000
```

That one runs all the others and stops whenever a decision is yours. If you would rather go one step at a time, use them in this order:

| | Prompt | What you have afterwards | How it is checked |
|---|---|---|---|
| 1 | [Connect the app](01-connect.md) | The studio opens your running app and signs in | `pnpm studio check` |
| 2 | [Map the modules](02-map.md) | Every module, role and page of the app | `pnpm studio study` |
| 3 | [Study the features](03-features.md) | Real steps and rules, each with the code that proves it | `pnpm studio study` |
| 4 | [Verify the study](04-verify.md) | The same study after a second, suspicious look | `pnpm studio study` |
| 5 | [Match the look](05-theme.md) | Your colors, font and logo on every film | `pnpm studio theme` |
| 6 | [Plan the episodes](06-plan.md) | Series and episodes that cover every feature | `pnpm studio plan` |
| 6b | [Direct the episode](06b-direct.md) | One page that says how the film moves and where the eye goes | You see it in the storyboard |
| 7 | [Write the scripts](07-scripts.md) | One script per episode, proven on the real screens, and its storyboard in pictures | `pnpm studio storyboard <episode>` |
| 8 | [Make the films](08-film.md) | Finished videos with subtitles | `pnpm studio episode <episode>` |
| 9 | [Add a voice](09-voice.md) (optional) | Speech from ElevenLabs, your own recordings, or any program | `pnpm studio voice:cost <episode>` |
| 10 | [Review a film](10-review.md) | A list of what to fix, or a film worth publishing | `pnpm studio qa <episode>` |
| 11 | [Keep films up to date](11-keep-fresh.md) | Films that still match the app after it changes | `pnpm studio stale` |

In Claude Code each one is also a command: `/studio-connect`, `/studio-map`, and so on. `/studio` runs everything.

## What is yours to decide

The agent stops and asks you for these, and only these:

1. **Which app to film, and with which test account.** You write the password in `.env` yourself.
2. **Open questions.** Things the code does not answer.
3. **The plan.** Which episodes, in which order.
4. **Each storyboard,** the script as pictures, before anything is filmed.
5. **Money.** A paid voice always needs a limit from you, in credits.
6. **Each film,** before the finished file is made.

If you do not want to stop for 4 and 6, set `"approvals": false` in your `project.json`. The limit on paid voices stays.
