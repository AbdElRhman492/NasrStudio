# 9. Add a voice (optional)

**Goal:** the voice the person chose, ready to use, with nothing paid for that they did not agree to.

**Before this:** at least one silent film that the person likes.

## Ask first

| | What it is | Costs |
|---|---|---|
| `silent` | No sound. The steps are written on the screen | Nothing |
| `effects` | Soft clicks and quiet room sound. No speech and no music | Nothing |
| `voiced` with your own recordings | The person reads the script themselves | Nothing |
| `voiced` with a program on this computer | Any text-to-speech command | Nothing |
| `voiced` with ElevenLabs | A studio voice in many languages | Their credits |

Ask which one they want. Put the answer in `projects/<id>/project.json` as `sound`, and as `voice` if it is `voiced`. Every detail is in `docs/voice.md`.

## ElevenLabs

1. The person creates the key in their ElevenLabs account and writes it in `.env` as `ELEVENLABS_API_KEY`. Never ask for it in the chat, never read `.env`, and if a key is pasted into the chat, do not use it. Ask them to replace it.
2. `pnpm studio voice:list -p <id>` shows the voices in their account, with links to listen. It is free. The person chooses with their own ears.
3. `pnpm studio voice:add <voice id> --as anna -p <id>` saves the choice. It buys nothing.
4. Set `"sound": "voiced"` and `"voice": "anna"`.
5. `pnpm studio voice:cost <episode>` reads the price. Tell them the number, and wait for a limit.
6. The limit goes in with the approval of the script: `--spend 900`. Without one, nothing is bought. Above it, the work stops.

Every sentence is kept in `projects/<id>/voice/takes/`. It is never paid for twice, and changing one sentence buys one sentence. If a request got no answer, the studio stops and asks somebody to look at the account, because it may already be paid for. Do not work around that.

Use a voice from the library, or the person's own voice. Never clone the voice of somebody who did not agree to it.

## Their own recordings

Set `"voice": "import"`. Run `pnpm studio episode <episode>` to print the script. Each scene has a name, and its recording is named after it: `episodes/<episode>/audio/import/save.wav`. Any common sound format works. Levels, noise under the voice and silence at both ends are taken care of.

## A program on this computer

Write `projects/<id>/voice/<name>.json` with `"provider": "command"` and the command to run. `mac.json`, `windows.json` and `linux.json` in `projects/demo/voice/` use the voice of each system. Check the license of a voice before publishing films made with it.

## Words that sound wrong

Put them in `projects/<id>/voice/pronunciation.json`, spelled the way they should sound: `{ "SKU": "skew" }`. The screen keeps the real spelling. Where the voice should say more than the caption shows, use `narration` in the script.

**Done when** the voiced film passes `pnpm studio qa <episode> --voiced`. You cannot hear it. Say that, and leave the judgement to the person.
