# Contributing

Thank you for helping. Bug reports with a clear example are as welcome as code.

## Set up

```bash
pnpm install
pnpm studio setup
pnpm check
```

`pnpm check` runs the type check and all tests. Some tests open a real browser and some use ffmpeg, so the whole run takes around a minute. Nothing in it reaches the internet or spends money.

## Before you open a pull request

- `pnpm check` passes. GitHub repeats it on Windows, macOS and Linux, and makes the whole example film on each. The films are kept for a week under the run, so you can compare them.
- If you changed how a film looks, render the example and look at it: `pnpm studio render first-sale --effects`, then `pnpm studio qa first-sale --effects`. Put a picture from before and after in the pull request. If words or directions are involved, do the same with `first-sale-ar`.
- If you changed a file format, run `pnpm schemas` and update its page in `docs/`.
- One change per pull request.

## Have a strong graphics card?

The way the studio [picks the fastest way to draw](docs/how-it-works.md#speed) was measured on an Apple M4. The computers that test it on GitHub have no graphics card to speak of. If you have a card from NVIDIA, AMD or Intel, make the example film and open an issue with your card, your system, and the line that starts with `Fastest here`. It is worth as much as code.

## How this code is written

- **`core/` does not know any app.** Whatever belongs to one product goes in `projects/<id>/`.
- **Left to right and right to left are equal.** Every layout has to work in both.
- **A film depends only on its frame number.** No clocks, randomness, network or CSS animations.
- **Stop instead of guessing.** If a name appears twice or a value is missing, the studio says so. It never takes the first match.
- **Every system is equal.** Join paths with `node:path`, keep them in files with `/`, and start other programs with `runProgram`. No shell commands.
- **An error message says what is wrong and what to do.** In plain words, without a stack trace.
- **Comments say why.** The code already says what.

## Never include

Recordings, names or data from a real product, keys, or anything from a `.env`. Use Fernhouse, the example app, to show a problem. If it cannot show it, extend it.

By contributing you agree that your work is published under the MIT license of this project.
