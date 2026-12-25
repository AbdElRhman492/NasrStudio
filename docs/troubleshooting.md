# Troubleshooting

Start with `pnpm studio doctor`. Error messages name the file or the step they are about.

## Setting up

**The recording browser is not installed yet.** Run `pnpm studio setup`.

**ffmpeg: not installed.** Windows: `winget install Gyan.FFmpeg`. macOS: `brew install ffmpeg`. Ubuntu: `sudo apt install ffmpeg`. Then open a new terminal, because an open one does not know about it yet.

**ffmpeg is too old, or has no libx264.** The studio needs version 6 or newer with H.264. Ubuntu 22.04 comes with an older one, and Fedora with one that has no H.264. RPM Fusion has the full one for Fedora.

**Windows says that running scripts is disabled.** PowerShell blocks `pnpm.ps1`. Use the Command Prompt, or write `pnpm.cmd` in place of `pnpm`.

**A page address turns into `C:/Program Files/Git/...`.** Git Bash does that to everything that starts with a slash. Leave the slash out: `pnpm studio look orders`.

**A file cannot be changed on Windows.** Windows does not let anybody replace a file that is open. Close the film in your video player, then try again.

**A browser does not start on Linux.** It needs some system libraries: `pnpm exec playwright install-deps chromium`.

**Nothing answers at http://localhost:3000.** The studio does not start your app. Start it, open it in your own browser, then try again.

**The studio will not open an address.** It only opens this computer and the hosts under `testHosts`. See [Safety](safety.md).

## Recording

**There are two elements with this name.** Add `"inDialog"` if one of them is in a dialog. If they are really equal, say which one with `"row": { "at": 1, "of": 2 }`.

**The element was not found.** Open `failure.png`, which is named in the message. Then run `pnpm studio look <path>` to see how the page really calls it. An element without a name is a problem for people with a screen reader too, so the best fix is in the app.

**The `waitFor` is already true before the step.** It names something that was on the page all along, so it cannot show that the step worked. Wait for something new: a dialog, a new row, a changed total. If something should disappear, use `gone`. If only this step should have brought it, find out where it comes from. When it is left over from a rehearsal or an earlier take, the next answer is the one you need. When it is part of the test data, or an earlier step brought it, a `reset` changes nothing: wait for something else.

**The rehearsal worked, and now the record already exists.** A rehearsal saves real records, like a recording does. Give the project a [`reset`](project-file.md) command, so each take starts with the same data.

**The result was gone after reloading the page.** The app showed the result without saving it, or it lives on another page. If the app is right, take `afterReload` out of the proof.

**Something covers the page.** Put its selector under `hide`, or mark it as seen under `storage`.

## Films

**This caption takes 3 lines.** Shorten it. If the voice needs more words, put them in `narration`.

**No stop without a reason.** Nothing happens for too long. Usually two steps want to be one scene (`joins`), or `minHoldMs` is too high.

**Rendering is slow.** Run `pnpm studio doctor`. The line "Drawing films" says what draws them on this computer. The first film [measures that](how-it-works.md#speed), so it takes a little longer than the ones after it. If the computer was busy during that film, or you have a new graphics card or driver since, delete `.cache/speed.json` and the next film measures again. On an Apple M4, a film of 40 seconds is made in about 40 seconds.

**The computer struggles, or runs out of memory.** Write `STUDIO_RENDER_TABS=1` in `.env`. It uses the least memory.

**The film has wrong colors, black parts or torn pictures.** Update the driver of your graphics card. To draw with the processor only, write `STUDIO_GRAPHICS_CARD=off` in `.env`.

**Only 2.1GB of disk space left.** Recordings and films are in `episodes/*/raw` and `episodes/*/exports`. Both can be made again.

## Voices

**This script needs paid speech.** Add the limit you agree to: `--spend <credits>`. `pnpm studio voice:cost <episode>` tells you the price.

**A sentence may already be paid for.** The connection broke after the request went out. Look at the history in your ElevenLabs account. The message says what to do next.

**A field is named before the cursor gets there.** Set `phrase` on the steps of that scene. With your own recordings, leave a clearer pause at the commas, or write `phrases.json`.

## Still stuck

Open an issue with the output of `pnpm studio doctor`, the command, and the whole message. Leave out anything private: pictures of your app, your `.env`, your code.
