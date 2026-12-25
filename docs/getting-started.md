# Getting started

## What you need

| | |
|---|---|
| System | Windows 11, macOS 14, Ubuntu 22.04, Debian 12, or newer |
| Node | 22.18 or newer |
| pnpm | 11 |
| ffmpeg and ffprobe | 6 or newer |
| Disk | About 2GB for packages and browsers, and at least 3GB free while recording |
| Memory | 16GB is comfortable. With 8GB, write `STUDIO_RENDER_TABS=1` in `.env` |
| Graphics card | Not needed. If there is one and it is faster than the processor, it draws the films |
| A coding agent | Any that can read files and run commands |

Every command below is the same on all three systems. Only these first installations differ. Open a new terminal when they are done.

### Windows

In PowerShell:

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
```

Then, in a new window:

```powershell
npm install -g pnpm@11
```

If PowerShell answers that running scripts is disabled, use the Command Prompt instead. It runs the same commands. WSL works too, and counts as Linux.

Windows on ARM needs the x64 version of Node, because the film renderer has no ARM version.

### macOS

With [Homebrew](https://brew.sh):

```bash
brew install node ffmpeg
npm install -g pnpm@11
```

### Linux

Take Node from [nodejs.org](https://nodejs.org/en/download), because the one in your system is often older. Then:

```bash
sudo apt install ffmpeg
npm install -g pnpm@11
```

The browsers also need some system libraries. After `pnpm install` in the next step, run this once. It asks for your password:

```bash
pnpm exec playwright install-deps chromium
```

Ubuntu 22.04 and Debian 12 come with an older ffmpeg, and `pnpm studio doctor` says whether yours is new enough. Alpine and other systems without glibc do not work.

## 1. Install

```bash
git clone https://github.com/AbdElRhman492/NasrStudio.git
cd NasrStudio
pnpm install
pnpm studio setup
```

`setup` downloads two browsers, one to record your app and one to draw the film, and then checks your computer. If something is missing, it says what to install. You can repeat the check at any time with `pnpm studio doctor`.

## 2. Make the example film

The studio comes with a small app called Fernhouse, a plant nursery that keeps stock and takes orders. Nothing has to be started or set up for it:

```bash
pnpm studio episode first-sale
```

A few minutes later there is a finished film in `releases/first-sale/`. If this works, everything works. `first-sale-ar` is the same film in Arabic, right to left.

## 3. Prepare your app

- Run it on this computer, or on a test server, **with made-up data**. The studio presses real buttons and saves real records.
- Have a test account ready.
- Have a command that puts the test data back. Trying a script saves real records. If they are still there, they can stop the recording after it, or change what it shows. The studio runs the command by itself before and after every take, once it is under [`reset`](project-file.md) in the project file. If your app has none, your agent can suggest one.

## 4. Start the agent

Open your coding agent in the NasrStudio folder and say:

```text
Follow prompts/00-run-everything.md. My app is in ../my-app and runs at http://localhost:3000
```

In Claude Code, `/studio ../my-app http://localhost:3000` does the same.

The agent studies your code, checks itself against it, matches the look of your app, and comes back with a plan. After your yes it shows you the first episode as a storyboard, and films it once you like the pictures. From then on you decide what is next.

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
