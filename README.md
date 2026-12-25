<h1 align="center"><img src="docs/media/social.png" width="860" alt="NasrStudio. Your app, as a video course"></h1>
<p align="center">Point your coding agent at the app you already built.<br>
NasrStudio checks every claim against the code, films the real screens and hands you finished episodes.</p>

<p align="center"><img src="docs/media/demo.webp" width="860" alt="An episode made with NasrStudio: a plant is added to a shop and then sold, with captions, a moving camera and a cursor"></p>

Nobody recorded that screen by hand, and nobody edited it. The script is [one JSON file](episodes/first-sale/scenario.json), and the button names in it come from the app itself.

## What it does

You download the studio next to your project, point your coding agent at it, and say go. Then:

1. **It studies your app from the code.** Every module, every feature, every step and rule. Each claim carries a quote from your files, and the studio looks the quote up. What cannot be proven becomes a question for you.
2. **It takes on your look.** Your colors, your font, your corners, your logo. Until you choose them, films wear the studio's own white and blue.
3. **It plans the series.** One question per episode, in the order people need them, with no feature forgotten.
4. **It directs each episode, writes its script and tries it on the running app.** If a button is not there, you find out now and not in the film.
5. **It shows you a storyboard.** The film as pictures, with your real screens, the zoom, the words and the colors. If you do not like it, nothing was recorded yet.
6. **It films and renders.** 4K recording, a calm camera, a cursor that moves like a hand, captions, subtitles, and a check that the result was really saved.
7. **It tells you when a film is out of date.** Rename a button or change the code behind a step, and the studio names the episodes that need a new take.

You say yes twice per episode: to the storyboard before anything is filmed, and to the film before it is finished.

## Start

It works on Windows, macOS and Linux. You need Node 22.18 or newer, pnpm and ffmpeg ([how to install them on each system](docs/getting-started.md#what-you-need)), and a coding agent such as Claude Code, Codex, Cursor or Gemini CLI.

```bash
git clone https://github.com/AbdElRhman492/NasrStudio.git
cd NasrStudio
pnpm install
pnpm studio setup
```

See it work on the example app first. This makes the film above:

```bash
pnpm studio episode first-sale
```

Then run your own app with made-up data, open your agent in this folder, and say:

```text
Follow prompts/00-run-everything.md. My app is in ../my-app and runs at http://localhost:3000
```

In Claude Code, `/studio ../my-app http://localhost:3000` does the same. [Getting started](docs/getting-started.md) has every step.

## The prompts

One prompt runs everything. If you want to go step by step, this is the order:

| | | |
|---|---|---|
| 1 | [Connect the app](prompts/01-connect.md) | Address, sign-in, translations |
| 2 | [Map the modules](prompts/02-map.md) | Every module, role and page |
| 3 | [Study the features](prompts/03-features.md) | Real steps and rules, with evidence |
| 4 | [Verify the study](prompts/04-verify.md) | A second look that tries to prove it wrong |
| 5 | [Match the look](prompts/05-theme.md) | Your theme on every film |
| 6 | [Plan the episodes](prompts/06-plan.md) | Series, order, and what to leave out |
| 6b | [Direct the episode](prompts/06b-direct.md) | How the film moves, before its script |
| 7 | [Write the scripts](prompts/07-scripts.md) | One per episode, rehearsed on the real app and drawn as a storyboard |
| 8 | [Make the films](prompts/08-film.md) | Record, render, check |
| 9 | [Add a voice](prompts/09-voice.md) | Optional |
| 10 | [Review a film](prompts/10-review.md) | Look at it as a viewer |
| 11 | [Keep films up to date](prompts/11-keep-fresh.md) | After the app changes |

## With a voice, or without

| | | |
|---|---|---|
| **Silent** | The steps are written on the screen | Free |
| **Effects** | Soft clicks and quiet room sound. No music | Free |
| **Voiced** | [ElevenLabs](docs/voice.md#elevenlabs), [your own recordings](docs/voice.md#your-own-voice), or [any program on your computer](docs/voice.md#any-other-program) | Free, or your credits |

Paid speech is never bought without a limit you typed, and never twice for the same sentence.

## In your language

The films speak the language of your app. Right-to-left is not an afterthought: Arabic, Hebrew, Persian and Urdu turn the whole film around, including the camera, the captions and the numbers inside a sentence.

<p align="center">
<img src="docs/media/english.jpg" width="49%" alt="A scene from the English example">
<img src="docs/media/arabic.jpg" width="49%" alt="The same scene in Arabic, from right to left">
</p>

## What it is good at, and what it is not

- It films **web apps** in Chromium. It does not film phone apps or desktop programs, and pages are filmed at desktop width.
- It finds elements the way a screen reader does, by role and name. Apps with nameless buttons need a few fixes first, and those fixes help real people too.
- It works on your computer or a test server with made-up data. It [refuses live systems](docs/safety.md).
- It draws films with your graphics card when that is faster than your processor. The first film on a computer [finds that out](docs/how-it-works.md#speed).
- The checks catch a lot, and they do not replace your eyes and ears. Watch a film before you publish it.
- It runs on [Windows 11, macOS and Linux](docs/getting-started.md#what-you-need). It was developed on macOS, and every change is tested on all three.
- This is version 0.1. File formats may still change.

## What it is for, and what it is not for

NasrStudio is made for teaching people how to use software. It is not made for music or songs, or for anything forbidden (haram), and I ask you not to use it, or anything built from it, to make or promote such things.

<div dir="rtl">

> ⚠️ قال الله تعالى:
>
> **﴿وَلَيَحْمِلُنَّ أَثْقَالَهُمْ وَأَثْقَالًا مَعَ أَثْقَالِهِمْ وَلَيُسْأَلُنَّ يَوْمَ الْقِيَامَةِ عَمَّا كَانُوا يَفْتَرُونَ﴾** [العنكبوت: 13]
>
> 🚫 من يروّج المعصية لا يحمل وزره فقط، بل يحمل وزر من أضلّهم معه، وسيُسأل عن كل ما نشر وزيّن من باطل.

</div>

The meaning in English:

> Allah the Exalted says: "They will surely carry their own burdens, and other burdens together with their own, and on the Day of Resurrection they will surely be questioned about what they used to invent." (Quran, Al-Ankabut 29:13)
>
> Whoever promotes sin does not carry only their own burden. They also carry the burden of those they led astray, and they will be asked about every falsehood they spread and made attractive.

This is a sincere request from the author. It does not change the terms of the license below.

## Documentation

[Getting started](docs/getting-started.md) · [How it works](docs/how-it-works.md) · [Project file](docs/project-file.md) · [Study and plan](docs/study-format.md) · [Scripts](docs/scenario.md) · [Look](docs/theme.md) · [Voices](docs/voice.md) · [Safety](docs/safety.md) · [Troubleshooting](docs/troubleshooting.md)

## License

NasrStudio is [MIT](LICENSE). It renders with [Remotion](https://www.remotion.dev), which has its own license: free for individuals, non-profits and companies with up to 3 employees, and paid for larger companies. Check [their terms](https://www.remotion.dev/docs/license) before you use it at work. Everything else is listed in [THIRD_PARTY.md](THIRD_PARTY.md).

Ideas, bugs and pull requests are welcome. [Contributing](CONTRIBUTING.md) tells you how.
