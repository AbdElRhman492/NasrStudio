# Where the sounds come from

Every effect is made in `effects.ts` and the background in `bed.ts`, and they come out exactly the same every time. There is no music and no recording that belongs to someone else, so a rendered film can be published without a copyright claim over its sound.

| Sound | Made from | Licence |
|---|---|---|
| Mouse click | [Mouse Click Sound by Pixeliota](https://freesound.org/s/678248/), trimmed and softened | CC0 1.0 |
| Typing | Seven keys made from that same click | CC0 1.0 |
| Transition, focus, chapter, highlight, success | Arithmetic | MIT, like the rest of the code |
| Background | The quiet air of a room: filtered noise, without a single note | MIT, like the rest of the code |

`source/mouse-click.wav` is the only audio file in the repository.

## Rules the mix follows

- Each sound sits on the exact frame of its event, and nothing sounds unless something happens on the screen.
- A click comes from its side of the screen. Speech is always in the middle.
- Effects stay under the speech and drop 5 dB more while someone is talking.
- The background stays more than 20 dB under the speech.
- A film with speech is -16 LUFS with a true peak of -1.5 dBTP at most. A film with effects only stays quiet, because there is no speech to measure it by. `pnpm studio qa <episode>` measures this from the file itself.
