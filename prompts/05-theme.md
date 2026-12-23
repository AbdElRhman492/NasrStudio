# 5. Match the look

**Goal:** `projects/<id>/theme.json`, so every film looks like it was made by the team that made the app.

**Before this:** step 1 passes.

## Do this

1. Find the app's own design values in its code: CSS variables, a Tailwind or theme config, a tokens file. Use the values the app really paints with, not the ones in an old style guide.
2. Write `projects/<id>/theme.json`. It starts with the studio's own white and blue. Change `accent`, and everything else is worked out from it. The format is in `docs/theme.md`.
   - `accent`: the color of the main button
   - `radius`: the corner radius of the app's cards, in pixels
   - `stage`: the color behind the app's screen. Leave it out, and it is white with a breath of the accent. If the app itself is dark, use its dark color, and the words turn white.
   - `logo` and `mark`: copy the version made for white backgrounds into `projects/<id>/brand/`, or the light version if you chose a dark `stage`. If there is none, leave the logo out. The app's name is then set in type, which looks better than a logo nobody can see.
   - `fonts`: copy the files the app uses into `projects/<id>/fonts/`, and only if their license allows it. Otherwise leave it out. The studio comes with fonts for Latin and Arabic.
3. Draw it:

   ```bash
   pnpm studio theme -p <id>
   ```

   This paints six moments of a film on a sample page and measures the contrast of every pair of colors.
4. Open the picture and look at it next to the app. Is it the same color? Do the corners match? Is the logo sharp, and is anything cut off?

## Check

**Done when** every row of `pnpm studio theme` has a ✓, and the picture looks like it belongs to the app.

If a row fails, set that one color yourself under `colors` or `stageColors`. Do not change the accent to pass a check: it is the brand.

Show the person the picture. Change what they ask for and draw it again.
