# 6. Plan the episodes

**Goal:** `projects/<id>/plan.json`, with every feature in an episode, or left out for a reason.

**Before this:** step 4 passes.

## What makes a good episode

- **One question, one result.** The title is the question a user would type: "How do I take an order?" The result is what they have at the end.
- **Under 90 seconds and at most 7 scenes.** If a feature needs more, it is two episodes.
- **Something real happens.** The film ends with a result anyone can see on the page: a saved order, a changed number. If there is nothing to see at the end, it is probably not an episode.
- **It stands on its own.** Somebody who opens only this one still gets it. What they need first goes under `after`.

Do not make one episode per screen. Make one per job.

## Do this

1. Read the study. List every feature.
2. Put together the features one person does in one go. Adding a plant and selling it is one story.
3. Sort the episodes into series by when they are needed: the first day, every day, every week, the owner's corner. Not by menu.
4. Order them so nothing is used before it was shown.
5. Leave out what explains itself, and say so under `leftOut`. A form with two fields does not need a film.
6. Write `projects/<id>/plan.json`. The format is in `docs/study-format.md`, and `projects/demo/plan.json` is a finished example. Episode ids become folder and file names, so keep them short: `first-sale`, `pack-an-order`. If you have more than one project here, start them with the name of the project.

## Check

```bash
pnpm studio plan -p <id>
```

**Done when** it says every feature is covered.

## Then stop

Show the person the plan: the series, the titles in order, and what was left out and why. Ask what to change, and which episode to make first. Wait for the answer. Changing a plan costs a minute, and changing twenty films costs a week.
