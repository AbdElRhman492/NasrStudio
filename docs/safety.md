# Safety

The studio presses real buttons in a real app. These are the lines it does not cross, and what it leaves to you.

## It never films a live system

It opens `localhost`, `*.localhost`, `*.test`, and the hosts you write in full under `testHosts`. There are no wildcards, and there is no flag that turns this off. If a link leads somewhere else during a recording, the next step stops.

Only list a test server with made-up data. The studio cannot tell a test server from a live one by its name.

## It does not change your code

The app's folder is only read. The two exceptions are yours: the `reset` command in `project.json`, and whatever you write in `adapter.ts`.

## What leaves your computer

| | |
|---|---|
| Your code, study, scripts, recordings and films | Nothing. The studio does not upload them and has no telemetry of its own |
| Sentences for an ElevenLabs voice | Sent to ElevenLabs, only with `--spend` |
| Whatever your coding agent reads | Goes to the company behind your agent, under your agreement with them |

`pnpm studio setup` downloads browsers from Playwright and Remotion.

## Secrets

- Passwords and keys are in `.env`, which git ignores. `project.json` only holds the names of the variables.
- Signing in happens before the recording starts, and error messages leave the values out.
- Remotion Studio puts the variables of `.env` inside its page. `pnpm studio preview` gives it an empty file, and only listens on this computer.

## Before you publish your copy

`projects/` and `episodes/` describe your product: its modules, its rules, and pieces of its code as evidence. If your app is private, keep your copy of NasrStudio in a private repository.

Before you publish a film, look at the picture sheet once more for real names, numbers and addresses.

## Approvals

`pnpm studio approve` writes down who said yes, and in which words. It refuses names of AI tools, but it cannot know who is typing. The record is worth as much as the honesty of whoever writes it.
