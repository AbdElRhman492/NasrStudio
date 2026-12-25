# 7. Write a script

**Goal:** `episodes/<episode>/scenario.json`, proven by running every step on the real app, and a storyboard that shows how it will look.

**Before this:** `episodes/<episode>/direction.md` is written (`prompts/06b-direct.md`). Write one script at a time.

## Do this

1. Read the direction, and the features of this episode in the study: their steps, and above all their rules. The script does what the direction says. If the real page makes that impossible, change the direction first.
2. Open each page it touches with `pnpm studio look <path> -p <id>`, so you know the names that are really there. For a dialog, add `--open` with the button that opens it.
3. Read `docs/scenario.md`. Start from `episodes/first-sale/scenario.json`, which uses everything a normal episode needs.
4. Write the script:
   - **Steps** are actions on elements found by their role and name, the way a person finds them. There are no coordinates, and no waiting for a number of seconds.
   - **Every step says what must be visible afterwards** in `waitFor`. It has to be something that was not there before the step.
   - **Every name comes from the app:** `{{orders.new}}`, or `[[New order]]` without a dictionary.
   - **Values are made up and believable.** "Nadia Cole", not "Test 123". Never a real customer.
   - **`proof`** lists what must be readable on the page at the end. Set `afterReload` to true whenever the app saves something. This is what separates a film from a mock-up.
   - **`features`** names the ids from the study. This is how the studio later knows which films a change in the code affects.
5. Look at `reset` in `project.json`. The rehearsal presses the real buttons and saves real records, and without a `reset` they can stop the recording after it, or change what it shows. If the app needs one and it is missing, go back to `prompts/01-connect.md`.
6. Run it for real, without filming:

   ```bash
   pnpm studio rehearse <episode>
   ```

7. Look at the picture of every scene. Then fix the script and run it again until it passes.
8. Draw the storyboard:

   ```bash
   pnpm studio storyboard <episode>
   ```

   This paints the main moments of the film on the pictures of the rehearsal, with the real zoom, captions, cursor and colors. Nothing is recorded or rendered, and no voice is bought.
9. Open `episodes/<episode>/storyboard/storyboard.jpg` and compare it with the direction, picture by picture. Is the eye where the direction wants it? Is anything cut off or covered? Fix the script and draw it again before the person sees it.

## Writing the captions

- One sentence, one action. At most 70 letters.
- Say what to do, then why, if the why is not obvious: "Press {{orders.place}}, and the shelf counts itself".
- Name the button in the caption of the step that presses it. It is drawn as a button and lights up.
- Use the words of the person at the counter, not of the person who built it. "Who is buying", not "select the customer entity".
- Several fields in a row are one scene. The first step has the caption, the others have `"joins": true`, and `phrase` says which part of the sentence each field belongs to. Parts end at punctuation.

## The camera

- `full` for the first look at a page. `scene` for a form with several fields. `target` for one button. `result` for what appeared.
- One or two zoom levels in a film. 1.35 to 1.5 is comfortable, and above 1.8 people lose their place.
- `point` with a spotlight for a number worth noticing. Once or twice per film. Point at the line that holds the number and its label, not at the number alone.
- If the result is one row among others that look like it, `point` at that row in the last step.

## When a step fails

The message names the step and what it was looking for, and `failure.png` shows the page. Usually the name is slightly different, or appears twice. If the same name appears twice, add `inDialog`, or `row` if the elements really are equal.

If the app itself is wrong (a crash, a wrong total, a text in the wrong language), stop and tell the person. Never write a script that hides it.

## Check

**Done when** `pnpm studio rehearse <episode>` passes, every picture of the storyboard shows what its caption says, and no tip is left that you cannot explain.
