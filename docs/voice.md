# Sound and voices

Every film can be made in three ways. Choose one for the whole project with `sound` in `project.json`, or for a single render with a flag.

| | What you hear | Costs |
|---|---|---|
| `silent` | Nothing. The steps are on the screen | Free |
| `effects` | Soft clicks, short signals, and the quiet air of a room | Free |
| `voiced` | All of that, and speech | Free, or your ElevenLabs credits |

```bash
pnpm studio render first-sale --silent
pnpm studio render first-sale --effects
pnpm studio render first-sale --voiced --voice anna
```

All three come from the same recording. Subtitles are made for each one. There is no music in any of them.

Start silent. Once the words are settled, add speech.

## ElevenLabs

1. Create an API key in your ElevenLabs account. It needs access to text to speech, voices, models and your subscription, for reading the balance.
2. Copy `.env.example` to `.env`, and write the key there.
3. Listen, and choose:

   ```bash
   pnpm studio voice:list
   pnpm studio voice:add <voice id> --as anna
   ```

4. In `project.json`: `"sound": "voiced", "voice": "anna"`.
5. See the price before you buy:

   ```bash
   pnpm studio voice:cost first-sale
   ```

6. Set a limit when you approve the script, or when you render: `--spend 900`.

`projects/<id>/voice/anna.json` holds the settings:

```json
{
  "schemaVersion": 1,
  "id": "anna",
  "name": "Anna",
  "provider": "elevenlabs",
  "voiceId": "abcdefghij0123456789",
  "model": "eleven_v4",
  "language": "en",
  "stability": 0.5,
  "similarity": 0.75,
  "seed": 1,
  "tempo": 1
}
```

`tempo` changes the speed on your computer, so it costs nothing. Every other field makes the sentences new, and they are paid for again.

### How your credits are protected

- Nothing is bought without `--spend`. The studio works out the price first, and stops if it is above your limit or your balance.
- Each sentence is saved in `projects/<id>/voice/takes/` and used again for as long as its words stay the same. Keep that folder in git.
- A request is never repeated by itself. If no answer came, the studio stops and tells you to look at your account first.
- The name of the voice is compared with your account before anything is bought.

## Your own voice

Set `"voice": "import"`. `pnpm studio episode <episode>` prints the script with the name of each scene. Record one file per scene and put them here:

```text
episodes/first-sale/audio/import/question.wav
episodes/first-sale/audio/import/add.wav
episodes/first-sale/audio/import/name.wav
```

wav, mp3, m4a, aac, flac, aiff and ogg all work. The studio trims the silence, evens out the level and cleans up the low rumble. A phone in a quiet room is good enough.

Leave a short pause at commas. That is how the picture knows where each part of the sentence begins. If you speak fast, write the starts yourself in `phrases.json` next to the recordings, in milliseconds: `{ "name": [0, 1120, 3920] }`.

## Any other program

Every command that writes a sound file can be a voice:

```json
{
  "schemaVersion": 1,
  "id": "mac",
  "name": "Samantha, from macOS",
  "provider": "command",
  "run": ["say", "-v", "Samantha", "-f", "{textFile}", "-o", "{out}"],
  "ext": "aiff"
}
```

`{text}` is the sentence, `{textFile}` is a file with the sentence in it, and `{out}` is where the sound goes. There is no shell in between, so quotes and symbols in a sentence are safe. The program also finds the two files in the variables `STUDIO_TEXT_FILE` and `STUDIO_OUT`, which is the safe way in a PowerShell command: `windows.json` shows it.

The example project has one for each system, so you can try it at once:

| System | | |
|---|---|---|
| Windows | `pnpm studio render first-sale --voiced --voice windows` | Uses the voice chosen in the Windows settings |
| macOS | `pnpm studio render first-sale --voiced --voice mac` | |
| Linux | `pnpm studio render first-sale --voiced --voice linux` | First: `sudo apt install espeak-ng` |

Copy the file from `projects/demo/voice/` into your own project to use it there.

The voices that come with an operating system are often licensed for personal use only. Read the terms before you publish a film with one.

## When a word sounds wrong

`projects/<id>/voice/pronunciation.json` changes what is said, not what is shown:

```json
{ "SKU": "skew", "SQL": "sequel" }
```

It matches whole words. To say more than the caption shows, use `narration` in the script.

## What nobody can check for you

The studio measures loudness, pauses, and whether a sentence was cut short. It cannot hear whether a word is pronounced well. Listen before you publish.
