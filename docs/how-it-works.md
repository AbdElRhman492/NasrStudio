# How it works

<p align="center"><img src="media/machine.webp" width="640" alt="Code falls into a blue machine, and a strip of film with the screens of an app comes out"></p>

An agent is good at reading code and writing. It is bad at knowing when it is wrong. So the work is divided: the agent writes files, and the studio checks every one of them against something real.

```text
your code ──> study ──> plan ──> script ──> rehearsal ──> storyboard ──> recording ──> film ──> checks ──> release
              │         │        │           │              │              │                       │
   quotes are looked    │        │     every step runs   a person says    the result has to     more than 20
   up in your files     │        │     on the real app   yes to pictures  be on the page        measurements
                  every feature  names come from
                  has a place    your dictionary
```

## The study

For each feature the agent writes the steps a person takes and the rules that apply. Every one carries evidence: a file, and a piece of that file. `pnpm studio study` opens each file and looks for the quote. It also checks that every button name exists in your app, and that no page of the app was forgotten.

A quote that exists can still be misunderstood, so the next prompt goes through the study again and tries to prove it wrong.

## The script

A script never contains coordinates, and never waits for a number of seconds. It says "press the button called New order, until the New order dialog is open". If there are two such buttons, or none, the studio stops and shows you the page.

## The storyboard

A rehearsal keeps a picture from before and after every step, with the place of each element. `pnpm studio storyboard <episode>` puts the film's own camera, captions, cursor and colors on those pictures and draws the main moments on one sheet, `episodes/<id>/storyboard/storyboard.jpg`. It uses the same code as the film, so the words, the colors and the framing are the ones of the film. The movement and the sound are missing, and a close-up can come a moment earlier or later once the steps run at the pace of a person.

Nothing is recorded for it and no voice is bought.

## The recording

The studio opens your app in a real browser and runs the steps at a human pace. The picture is recorded in 4K while every press, field and page change is written down with its exact time and place in `events.json`. The cursor is not in the recording. It is drawn later, so it can move the way a calm hand does.

At the end comes the **proof**: the result has to be readable on the page. With `afterReload`, the page is loaded again first, which proves that your app saved it.

If anything fails, there is no film, and the last good recording stays where it was.

## The film

The script and the recording become a timeline: when the camera moves, what is lit, which words are on the screen. Waiting is cut out, and typing is shortened. Reading time is worked out from the length of each caption. If there is speech, the picture waits for the words, and the words wait for the hand.

[Remotion](https://www.remotion.dev) draws every frame from that timeline. The same script and recording give the same film each time.

Sound is mixed after the picture, so changing it never means rendering again.

### Speed

Which part of a computer draws a film fastest is different on each one. So the first film measures it. The studio draws three seconds from its middle:

1. with the processor
2. with the graphics card
3. on Windows and Linux, with an NVIDIA card also writing the video file
4. with one more browser tab at a time, for as long as that helps

It keeps a change only if it is at least 5% faster and the picture looks the same. A card draws the edges of letters and shadows a little differently, and not exactly the same twice. Both are too small to see. The answer is saved in `.cache/speed.json`, and `pnpm studio doctor` shows it. If the card stops in the middle of a film, the studio draws that film again with the processor and stays with it.

The recording is not faster with any of this. It runs at the pace of a person.

## The checks

`pnpm studio qa <episode>` measures the finished file and draws a sheet of pictures. Among other things:

- the size, frame rate, colors and format
- no black picture, and no stop without a reason
- enough time to read each caption
- the cursor on the element at every press
- a camera that is smooth, and rests between moves
- speech at -16 LUFS, and sound that is as long as the picture
- that the film, the timeline, the script and the recording all belong together

What it cannot measure is whether the film is any good. That is why a person sees the storyboard before filming, and the film before it is released.

## The stages

`pnpm studio episode <episode>` goes from stage to stage and remembers where it is. Nothing is repeated without a reason:

| You change | It does again |
|---|---|
| How long a step stays | The film |
| The zoom, or an effect | The storyboard, your approval, and the film |
| A caption | The rehearsal, the storyboard, your approval, and the film. In a voiced film also that one sentence |
| What a step does | The rehearsal, the storyboard, your approval, the recording, and the film |
| A color in the theme | The storyboard, your approval, and the film |

Episodes that were filmed before there were storyboards stay finished until something in them changes.

If the computer goes to sleep half way, run the same command again.

## The folders

| | |
|---|---|
| `core/` | The engine. It knows nothing about your app |
| `projects/<id>/` | Everything about one app |
| `episodes/<id>/` | Everything about one film |
| `releases/` | Finished films with `.srt` and `.vtt` subtitles |
| `status/` | The overview page and pictures of your pages |
