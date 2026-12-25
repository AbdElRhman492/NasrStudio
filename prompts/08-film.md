# 8. Make the film

**Goal:** a finished video with subtitles in `releases/<episode>/`.

**Before this:** the script passes its rehearsal, and its storyboard is drawn.

One command takes an episode from wherever it is to the next decision:

```bash
pnpm studio episode <episode>
```

Run it, do what it asks for, and run it again. Stages that are already finished are skipped, so it is always safe to repeat.

## First stop: the storyboard

It draws the storyboard if there is none, and prints every line as the viewer will read it, and hear it if there is a voice, with the price of a paid voice. Show the person the picture `episodes/<episode>/storyboard/storyboard.jpg`, the direction, and all of the lines, not a summary. Then wait. This is the cheap moment to change something.

When `approvals` is `false` in `project.json`, the command does not stop here. If the person asked to see the pictures first, run `pnpm studio storyboard <episode>` and wait for their answer before you run `episode`.

When they agree:

```bash
pnpm studio approve <episode> script --by "Their name" --words "What they said"
```

Add `--spend <credits>` if a paid voice is used, with the number they gave you.

**Only a person approves.** Write their name and their own words, never yours. If they changed something, change the direction and the script, draw the storyboard again, and show it again. Their yes covers the words, the camera and the colors they saw. When one of these changes, the studio asks again.

Then run `episode` again. It records the screen in 4K, makes the speech if there is any, renders the film and checks it. That takes a few minutes, so run it in the background if you can.

## If a check fails

The message says which one. The full list is in `episodes/<episode>/qa.<cut>.md`.

| It says | Usually it means |
|---|---|
| No stop without a reason | Two steps are too far apart. Join them into one scene, or lower `minHoldMs` |
| Enough time to read each caption | The caption is too long for what happens during it |
| The camera rests 1.5s between moves | Two different camera settings in quick succession. Give both steps the same one |
| Timeline made from this script and recording | The script changed after filming. Run `episode` again |

Fix the script, not the check. Then run `episode` again. It repeats only what the change needs.

## Look before you show it

Open the picture sheet `episodes/<episode>/exports/<episode>-<cut>-sheet.jpg` and go through every picture. Then follow `prompts/10-review.md`. Fix what you find before the person sees the film.

## Second stop: the film

Give the person the path of the video, and say what you checked and what only they can judge: the pace, the tone, the voice. Wait.

When they agree:

```bash
pnpm studio approve <episode> film --by "Their name" --words "What they said"
pnpm studio episode <episode>
```

**Done when** `releases/<episode>/` holds the video and its subtitles.

If they want something changed, the script is the place for it. To make a part again without changing anything, use `--redo rehearsal`, `--redo recording` or `--redo film`. `pnpm studio storyboard <episode>` draws the pictures again at any time.
