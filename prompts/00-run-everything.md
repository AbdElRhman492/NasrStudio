# Run the whole studio

You are going to turn one existing app into a series of finished training videos, using the NasrStudio folder you are in.

You need two things from the person: the folder with the app's code, and the address where the app runs on this computer. If either is missing, ask for both in one message and wait.

## Before you start

1. Read `AGENTS.md`. Its rules hold for the whole job.
2. Read every file in `prompts/`, and `docs/scenario.md`, before you do anything else. The steps lean on each other, and somebody who knows the last one makes better choices in the first.
3. Run `pnpm studio doctor`. If something is missing, say what it is and the command that installs it. `pnpm studio setup` downloads two browsers, so ask before you run it.
4. Run `pnpm studio projects`. If the person's app is already there, find the first step below whose check does not pass, and go on from it.

## The steps

Do these in order. Open each file again when you reach it. Do not start a step until the check of the one before it passes.

1. `prompts/01-connect.md`
2. `prompts/02-map.md`
3. `prompts/03-features.md`
4. `prompts/04-verify.md`
5. `prompts/05-theme.md`
6. `prompts/06-plan.md`, then **stop** and show the plan
7. For the first episode only: `prompts/06b-direct.md`, then `prompts/07-scripts.md`, then **stop** and show the storyboard
8. After the person said yes to the pictures: `prompts/08-film.md`, then **stop** and show the film
9. After the person has seen the first film and is happy with it: the same for the other episodes, in the order of the plan

Never record or render before the yes to the storyboard. Another picture costs a minute, and another film costs a whole round of work.

Finish one episode completely before you write the next script. Whatever the person dislikes in the first film would otherwise be repeated in all of them.

Voice is optional. Films start without speech, with the steps written on the screen. If the person wants a voice, follow `prompts/09-voice.md` after the first silent film is approved, because by then the words are settled and nothing is paid for twice.

## When you stop

Stop at the three places above, at every approval `pnpm studio episode` asks for, and whenever a step tells you to. Say in a few lines: what is finished, what the check said, what you need from the person. Give the path of the picture or film to look at.

Everything is saved in files, so a new session can carry on from any point by following this prompt again.

## At the end

Report:

- the episodes that are finished, with their paths in `releases/`
- the features without an episode, and why
- the open questions that are still open
- anything in the app that looked broken while you were filming it
