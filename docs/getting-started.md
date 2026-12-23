# Getting started

## What you need

| | |
|---|---|
| Node | 22.18 or newer |
| pnpm | 11 or newer. `corepack enable` is enough if your Node comes with Corepack |
| ffmpeg and ffprobe | macOS: `brew install ffmpeg`. Ubuntu: `sudo apt install ffmpeg` |
| Disk | About 2GB for packages and browsers, and at least 3GB free while recording |
| Memory | 16GB is comfortable. With 8GB, set `STUDIO_RENDER_TABS=1` |
| A coding agent | Any that can read files and run commands |

NasrStudio is developed and tested on macOS. Linux should work, and the tests are set up to run on Ubuntu. On Windows, use WSL.

## 1. Install

```bash
git clone https://github.com/AbdElRhman492/NasrStudio.git
cd NasrStudio
pnpm install
pnpm studio setup
```

`setup` downloads two browsers, one to record your app and one to draw the film, and then checks your computer. You can repeat the check at any time with `pnpm studio doctor`.

## 2. Make the example film

The studio comes with a small app called Fernhouse, a plant nursery that keeps stock and takes orders. Nothing has to be started or set up for it:

```bash
pnpm studio episode first-sale
```

A few minutes later there is a finished film in `releases/first-sale/`. If this works, everything works. `first-sale-ar` is the same film in Arabic, right to left.

## 3. Prepare your app

- Run it on this computer, or on a test server, **with made-up data**. The studio presses real buttons and saves real records.
- Have a test account ready.
- If there is a command that puts the test data back, keep it at hand. Every film then starts from the same place.

## 4. Start the agent

Open your coding agent in the NasrStudio folder and say:

```text
Follow prompts/00-run-everything.md. My app is in ../my-app and runs at http://localhost:3000
```

In Claude Code, `/studio ../my-app http://localhost:3000` does the same.

The agent studies your code, checks itself against it, matches the look of your app, and comes back with a plan. After your yes it makes the first film. From then on you decide what is next.

## 5. Follow along

```bash
pnpm studio status
```

This writes `status/index.html`. It shows every episode, the stage it is at, the script that is waiting for you, and the finished films. It is a plain file on your disk and needs no server.

## Where to go next

- [How it works](how-it-works.md): the stages, and why there are so many checks
- [The project file](project-file.md): sign-in, hiding things, resetting data
- [Scripts](scenario.md): everything a step can do
- [Voices](voice.md): silent, effects, your own recordings, ElevenLabs
- [Safety](safety.md): what the studio will not do, and what stays on your computer
- [Troubleshooting](troubleshooting.md)
