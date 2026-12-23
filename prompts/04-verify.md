# 4. Verify the study

**Goal:** the same study, after somebody has tried to prove it wrong.

**Before this:** step 3 passes.

The check in step 3 proves that every quote exists. It cannot know whether the quote means what the study says. That is your job now. If you can, do this in a new session or with another agent, because whoever wrote a mistake is the last one to see it.

## Do this for every feature

1. **Read the evidence in its place.** Open the file, and read what is around the quote. Does it really prove the sentence? Is there a condition above it that changes the meaning? Is it dead code, or behind a flag that is off?
2. **Walk through the steps on the real screen.** Use `pnpm studio look <path> -p <id>` for each page. Are the names there, spelled the same way? Is a step missing between two others?
3. **Try to break each rule.** Look for a second place in the code that says something else. What the server enforces is the truth, and what the form shows is only a hint. Every rule whose only evidence is a hidden or disabled button is wrong until you find the line on the server.
4. **Look for what is missing.** Buttons on the page that no feature mentions. Fields that are required and not in the steps. Things a role cannot do.
5. **Read it as the viewer.** Would a person who has never seen this app know what to press, and how to tell that it worked?

Correct what is wrong in the study files. Do not soften a wrong sentence until it is vague enough to be true.

## Check

```bash
pnpm studio study -p <id>
```

**Done when** the check passes again and you have been through every feature.

Then tell the person, in one message:

- how many claims you looked at, and what you corrected
- the open questions, numbered, each one answerable in a sentence
- anything that looks like a mistake in the app itself. Report it. Do not work around it.

Write their answers into the study. An answer from the person that is not in the code stays a note under `questions`, so nobody mistakes it for something the code says.
