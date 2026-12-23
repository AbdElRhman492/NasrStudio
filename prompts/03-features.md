# 3. Study the features

**Goal:** one file per module in `projects/<id>/study/modules/`, with every feature, its real steps, and the rules the code enforces.

**Before this:** step 2 is done.

This is the step the whole series stands on. A film can only be as right as the study behind it.

## Rules for this step

- **Every step and every rule carries evidence:** a file, and a piece of that file copied exactly. The studio looks the quote up. If it is not there, the study fails.
- **A quote has to prove the claim.** The import line of a component does not prove what its button does. Quote the handler, the condition, or the text.
- **Button names come from the app.** Write `{{orders.new}}` for a key in the app's dictionary, or `[[New order]]` for the exact words when there is no dictionary. Never translate or improve a name.
- **What you cannot find is a question.** Write it under `questions`. Never fill a gap with what is likely.

## Do this, one module at a time

1. Start at the screen and follow the code all the way down: page, form, validation, request, the server that answers it, and what is saved. Tests are worth reading, because they say what the app promises.
2. Write down each **feature**: something a person comes to do and leaves with a result. "Take an order" is a feature. "The orders page" is a screen.
3. For each feature, write the **steps** a person really takes, one action each:
   - `do`: "Press {{orders.place}}"
   - `see`: what changes on the screen, which is how the viewer knows it worked
   - what happens when it goes wrong, if a beginner is likely to run into it, belongs in `rules`
4. Write the **rules**: limits, required fields, who may do it, what cannot be undone, what else changes by itself. Look for these on the server as well, because a form often leaves some of them out. A hidden or disabled button proves nothing about the rule: quote the line on the server that refuses. If the server has no such line, it is not a rule, and it may be a mistake in the app worth reporting.
5. Look at the real page and compare its names with what you read:

   ```bash
   pnpm studio look orders -p <id>
   ```

   This opens `/orders`. It lists every name on the page and takes a picture. Add `--open "New order"` to press a button first and see what is inside its dialog. If the page and the code disagree, find out why before you write anything.
6. Save `projects/<id>/study/modules/<module>.json`. The format is in `docs/study-format.md`, and `projects/demo/study/modules/orders.json` is a finished example.
7. Run the check, fix this module, then go on to the next.

If you can hand work to other agents, give each of them one module and this file. Two agents never write to the same file.

## Check

```bash
pnpm studio study -p <id>
```

**Done when** it ends with "every claim points at code that is really there": no problems, no missing modules, no pages without a home.

Do not get there by deleting. When a quote is wrong, go back to the code and find out what is true.
