# 6b. Direct the episode

**Goal:** `episodes/<episode>/direction.md`, one short page that says how this film moves, before a word of its script is written.

**Before this:** the person agreed to the plan. Direct one episode at a time.

You are the art director now. The plan says what the film teaches. You decide how it feels to watch: where the eye goes, how fast it moves, and what the viewer remembers.

## Read first

1. The features of this episode in the study, and its line in the plan.
2. `docs/scenario.md`. A film can only do what is written there, so direct with those tools and no others.
3. Each page the episode touches: `pnpm studio look <path> -p <id>`. Look at the picture, not only at the names.
4. The `direction.md` of the episodes before this one. A series has one hand.

## Decide

Write `episodes/<episode>/direction.md` with these headings, two or three lines under each. `episodes/first-sale-ar/direction.md` is a finished one, in Arabic. Write yours in the language of the film.

- **The one thing.** What the viewer still knows tomorrow. Everything else in the film serves it.
- **Opening.** The question on the title, the first page, and why somebody would care. Show the whole page before anything moves.
- **Scenes.** A list, at most 7: what happens, and what the eye should be on. One idea in each.
- **Camera.** One or two zoom levels between 1.35 and 1.5, and where they are used. Say where the camera stays still, too.
- **Attention.** The one or two moments that get a spotlight or a callout, and why those. If everything is lit, nothing is.
- **Pace.** Where the film is quick, such as several fields in one scene, and where it waits, such as a number worth reading.
- **Words.** Who is talking to whom, in one sentence, with one caption as an example.
- **Ending.** The proof the viewer sees on the page, and what comes next.

## Rules for this step

- Nothing is made up. A page, a button or a result that is not in the study or on the screen is not in the direction.
- The colors, the font and the logo are already decided in `theme.json`. Do not choose others here.
- Do not ask for what the studio cannot do: no filmed people, no drawn scenes, no transitions, no music.

**Done when** somebody else could write the script from this page, and every line of it can be done with `docs/scenario.md`.

You do not stop here. The person sees the direction together with the storyboard, where they can judge it by looking. Go on with `prompts/07-scripts.md`.
