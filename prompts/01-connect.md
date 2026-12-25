# 1. Connect the app

**Goal:** the studio can open the running app, sign in, and read its button names.

**You need from the person:** the folder of the app's code, its address on this computer, and whether the data in it is made up. Ask for whatever is missing in one message.

## Rules for this step

- The app's folder is read only. Everything you write goes into `projects/<id>/` in this folder.
- Film a local or test copy with made-up data. The studio presses real buttons and saves real records. If the address looks like a live system, stop and say so. Never add a production host to `testHosts`.
- Never ask for a password in the chat, and never write one in a file. The person writes it in `.env`. You only write the names of the variables.
- Do not start, stop, migrate or seed anything in the app unless the person says yes to that exact command.

## Do this

1. Look at the app before you ask anything: its README, its package or project file, how it starts, where its translations are, how its pages are listed, how people sign in.
2. Make the project. The id is short, in lowercase:

   ```bash
   pnpm studio init shop --repo ../my-app --url http://localhost:3000 --name "My App" --language en
   ```

   `--language` is the language of the app's screens. The films use the same one. For Arabic, Hebrew, Persian or Urdu the whole film turns right to left by itself.
3. Fill in `projects/<id>/project.json`. Every field is explained in `docs/project-file.md`. Look for:
   - `labels.files`: the JSON translation files for that language. If the app has none, leave it out.
   - `study.routes`: patterns for the files that each stand for one page, such as `src/app/**/page.tsx` or `src/pages/**/*.vue`. This is how the studio notices a page nobody studied. If the pages are files and a router lists them too, use the page files. Only if there is no file per page, leave it empty and be extra careful in step 2.
   - `signIn`: the path, the exact labels of the two fields and the button, and what is visible once you are in.
   - `hide`: selectors for cookie bars, chat bubbles and developer badges.
   - `storage`: values that mark a welcome tour as already seen.
   - `reset`: a command that puts the test data back. An app that saves anything needs it before the first rehearsal. A rehearsal saves real records too, and they can stop the recording after it, or change what it shows. Look for a command that exists. If there is none, suggest one that lives in `projects/<id>/`, runs with `"in": "project"`, and touches only the test data. Add it only after the person says yes to it. An app that starts with fresh data for every take, like the example, does not need one.
   - `timezone`, and `strings` if the language is not English.
4. If the app needs a sign-in, copy `.env.example` to `.env` if there is no `.env` yet, tell the person which variable names you used, and wait until they have filled them in. Do not open `.env` yourself after that.
5. Only if `project.json` cannot say something (labels that are not JSON, an app the studio should start by itself, special preparation), write `projects/<id>/adapter.ts`. `projects/demo/adapter.ts` is an example.

## Check

```bash
pnpm studio check -p <id>
```

Then open the picture it names and look at it.

**Done when** the picture shows the app's real first page after sign-in, in the right language, with nothing covering it, and `reset` is filled in, or you can say why this app does not need it.

If the page is empty, still loading, or a sign-in form, it is not done. Read the message, fix the field it is about, and run the check again.
