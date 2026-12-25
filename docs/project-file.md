# The project file

`projects/<id>/project.json` tells the studio how to open one app. `pnpm studio init` writes the first version, and your editor completes the rest from `schemas/project.schema.json`.

```json
{
  "$schema": "../../schemas/project.schema.json",
  "schemaVersion": 1,
  "id": "shop",
  "name": "My Shop",
  "repo": "../my-shop",
  "url": "http://localhost:3000",
  "language": "en",
  "timezone": "Europe/Berlin",
  "labels": { "files": ["src/locales/en.json"] },
  "signIn": {
    "path": "/login",
    "user": "E-mail",
    "password": "Password",
    "submit": "Sign in",
    "done": { "target": { "role": "link", "name": "Orders" } },
    "accounts": {
      "owner": { "user": "SHOP_OWNER_EMAIL", "password": "SHOP_OWNER_PASSWORD" }
    }
  },
  "hide": ["#cookie-bar", ".chat-bubble"],
  "storage": { "local": { "tour-seen": "true" } },
  "reset": { "run": ["pnpm", "db:reset-demo"] },
  "study": { "routes": ["src/app/**/page.tsx"] },
  "sound": "silent"
}
```

| Field | What it does |
|---|---|
| `id` | The same as the folder name |
| `name` | The name customers know. It is set in type when there is no logo |
| `repo` | The app's code, seen from the studio folder. It is only ever read |
| `url` | Where the running app answers. Leave it out if the adapter starts the app |
| `testHosts` | Test servers that are not on this computer, each written in full. See [Safety](safety.md) |
| `language` | The language of the app and of the films, like `en`, `ar-EG` or `pt-BR` |
| `dir` | `ltr` or `rtl`. Worked out from the language, so you rarely need it |
| `timezone` | The time zone the app sees while it is filmed |
| `viewport` | The size of the page. 1280 × 720, recorded at three times that size |
| `labels.files` | JSON dictionaries of the app. Nested keys are joined with dots: `orders.new` |
| `signIn` | See below |
| `hide` | CSS selectors of things that do not belong in a lesson |
| `storage` | `local` and `session` storage that is set before the first page opens |
| `reset` | A command that puts the test data back. It runs before and after every take. `"in": "project"` runs it in the project folder and not in the app |
| `sound` | `silent`, `effects` or `voiced`. See [Voices](voice.md) |
| `voice` | For `voiced`: a file name in `voice/`, or `import` |
| `approvals` | `true` stops for a person at the storyboard, before filming, and at the film, before the release. `false` draws the storyboard and runs straight through. A paid voice always needs a limit |
| `strings` | The four texts the film adds by itself: `next`, `done`, `step`, `draft`. Translate them for other languages. `projects/demo-ar` shows how |
| `study.routes` | Patterns for files that each stand for one page. Every match has to be covered by the study |

## Signing in

`user`, `password` and `submit` are the texts on the page: the labels of the two fields and the name of the button. `done` is what is visible once you are in.

`accounts` holds **names of variables**, not values. The values are in `.env`:

```bash
SHOP_OWNER_EMAIL=owner@example.com
SHOP_OWNER_PASSWORD=...
```

With several accounts, a script chooses one with `"as": "owner"`. Signing in happens before the recording starts, so it is never in the film.

## When JSON is not enough

`projects/<id>/adapter.ts` can take over the rest. Every part is optional:

```ts
import { defineAdapter } from '../../core/capture/adapter';

export default defineAdapter({
  start: async () => 'http://localhost:4310', // start the app yourself and return its address
  stop: async () => {},
  labels: async () => ({ 'orders.new': 'New order' }), // dictionaries that are not JSON
  prepare: async (page, as) => {},                     // after signing in, before recording
  reset: async () => {},                               // put the test data back
  proofs: {},                                          // your own checks for a result
  closed: () => undefined,                             // a reason not to film right now
});
```

`projects/demo/adapter.ts` starts the example app for each take. An adapter is code that runs on your computer, so read it before you use one that somebody else wrote.
