# 2. Map the modules

**Goal:** `projects/<id>/study/app.json`, a complete map of the app: what it is for, who uses it, and every module it has.

**Before this:** step 1 passes.

## Rules for this step

- Everything comes from the code. A module is there because you read its files, not because apps like this one usually have it.
- Follow the code, not the README. A README describes the app somebody planned.
- The map is for a person who will use the app, not for a developer. "Orders" is a module. "Shared hooks" is not.

## Do this

1. Find every way into the app: the router or the pages folder, the navigation menu, the settings, and anything that only opens from a button.
2. Find who may do what: roles, permissions, plans, feature flags. Look where they are enforced as well as where they are shown.
3. Group the pages into modules the way the app's own menu does. If the menu disagrees with the code, the menu wins, because that is what the viewer sees.
4. Put the modules in the order a new user meets them. What has to exist before something else can work? That comes first.
5. Write `projects/<id>/study/app.json`. The format is in `docs/study-format.md`, and `projects/demo/study/app.json` is a finished example.
   - `summary`: two or three sentences a customer would understand
   - `audience`: the person the films are for
   - `roles`: each with a quote from the code that proves it. Leave it out if everybody can do everything.
   - `modules`: an id, the name from the menu, and why somebody needs it
   - `leftOut`: page files that need no module, such as redirects, error pages, and unfinished work behind a flag. Each one with its reason.

## Check

```bash
pnpm studio study -p <id>
```

It will list every module as "without a study yet", and the pages nobody has mentioned. Both are expected now. Go through the list of pages: each one belongs to a module you wrote down, or goes under `leftOut`.

**Done when** the file is valid, and you can say for every page in that list which module will cover it.

Show the person the modules in order, in one short list, and ask only this: is anything here that should not be filmed? Then go on.
