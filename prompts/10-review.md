# 10. Review a film

**Goal:** a short list of real problems, or a film that is worth publishing.

Do this in a new session if you can. You are the viewer now, not the author.

```bash
pnpm studio qa <episode>
```

This runs the measurable checks and draws the picture sheet at `episodes/<episode>/exports/<episode>-<cut>-sheet.jpg`. Open the sheet at full size. The checks cannot see any of the following, and you can.

## Is it true?

- Compare every caption with the study. Does the film claim anything the code does not do?
- Is every button in a caption the button in the picture?
- Does the last picture really show the result that the title promised?

## Is it clear?

- Read only the captions, in order. Is it enough to do the job yourself?
- Is the thing the caption talks about inside the picture, large enough, and not covered by the cursor?
- Is a step missing that a beginner would stumble over?

## Is it clean?

- No real names, phone numbers, addresses or e-mails
- No browser badge, cookie bar, error message or half-loaded page
- No cut-off title, no word alone on a line, no sentence that needs reading twice
- Numbers and names read correctly in right-to-left films

## Then

Write down each problem as: the time in the film, what is wrong, and which field in the script fixes it. Fix them, run `pnpm studio episode <episode>` again, and look again. Two rounds are normal.

If something is wrong with the app and not with the film, report it separately.

**Done when** you would send this film to a customer. Then show it to the person. The last word is theirs, and you never write their approval for them.
