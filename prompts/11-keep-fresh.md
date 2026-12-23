# 11. Keep films up to date

**Goal:** no published film shows something the app no longer does.

Do this after a release of the app, or on a schedule.

```bash
pnpm studio stale -p <id>
```

A film is listed when a name it shows has changed, or when the code behind its steps is different from the day it was filmed.

## For each film on the list

1. See what changed: `git -C <the app> diff <filmed commit> -- <the files it names>`. The filmed commit is `revision` in `episodes/<episode>/events.json`.
2. Bring the study up to date first: the steps, the rules, and the quotes. Then run `pnpm studio study -p <id>`.
3. Decide:
   - **Nothing the viewer sees has changed.** Film it again without touching the script: `pnpm studio episode <episode> --redo recording`. This also marks it as current.
   - **A name changed.** If the script uses `{{keys}}`, it already has the new one. Rehearse, and film again.
   - **The steps changed.** Rewrite the script with `prompts/07-scripts.md`.
   - **The feature is gone.** Tell the person which published film should be taken down.
4. New sentences in a paid voice cost credits again, and only those. Ask for a new limit.

## New features

`pnpm studio study -p <id>` lists pages that nobody has mentioned yet. For each of them follow `prompts/03-features.md`, then `prompts/04-verify.md`, and add it to the plan with `prompts/06-plan.md`.

**Done when** `pnpm studio stale`, `study` and `plan` all pass. Tell the person which films were replaced, and which published copies they have to exchange.
