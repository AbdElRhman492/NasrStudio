# Scripts

One file, `episodes/<episode>/scenario.json`, is the whole script of one film. `episodes/first-sale/scenario.json` is a complete one.

```json
{
  "$schema": "../../schemas/scenario.schema.json",
  "schemaVersion": 1,
  "id": "first-sale",
  "project": "demo",
  "title": "How do I add a plant and sell it?",
  "result": "A new plant on the shelf, and its first order.",
  "startPath": "/plants",
  "features": ["plants.add", "orders.create"],
  "steps": [],
  "proof": { "expect": { "total": "$37.00" }, "afterReload": true, "caption": "The order is saved" }
}
```

| Field | |
|---|---|
| `title` | The question the film answers. It opens the film |
| `result` | What the viewer has at the end. Shown under the title |
| `summary` | One sentence at the end |
| `next` | The title of the next film |
| `features` | Ids from the study. They tell the studio which code this film depends on |
| `as` | Which account from `project.json` does the work |
| `values` | For dictionary texts with slots: `Add {name}` needs `{ "name": "Silver fern" }` |

## Names

| You write | It means |
|---|---|
| `{{orders.new}}` | The text the app has for this key today. If the app renames the button, the film follows |
| `[[New order]]` | Exactly these words, for apps without a dictionary |

In a caption, both are drawn as a button, and the film stops if the page never shows that name. In a `target` or a `waitFor` both work too, and there the plain words are enough: `"name": "New order"`.

## Steps

```json
{
  "id": "save",
  "action": "click",
  "caption": "Press {{plants.save}}, and it joins the shelf",
  "target": { "role": "button", "name": "{{plants.save}}" },
  "waitFor": { "dialogClosed": "{{plants.add}}" },
  "camera": { "zoom": 1.5, "focus": "target" }
}
```

| `action` | Also needs | |
|---|---|---|
| `click` | `target` | |
| `fill` | `target`, `value` | Types into a field |
| `select` | `target`, `option` | For a real `<select>`. A list built from other elements takes [two clicks](#a-list-that-is-not-a-real-select) |
| `press` | `target`, `key` | A key such as `Enter` |
| `goto` | `path` | Opens a page directly. Pressing the link is nearly always better |
| `point` | `target` | Nothing is pressed. The cursor points and the rest goes dim. `upTo` lights everything between two elements |

### Finding an element

| `target` | |
|---|---|
| `{ "role": "button", "name": "Save" }` | The normal way. The full name, as a screen reader says it |
| `... "inDialog": "New order"` | Only inside this dialog |
| `... "row": { "at": 1, "of": 3 }` | One of several equal elements, on purpose. Another number stops the film |
| `{ "role": "row", "contains": "Silver fern" }` | An element that holds this text |
| `{ "testId": "order-total" }` | A `data-testid` |
| `{ "css": ".total" }` | The last resort |

`pnpm studio look orders` lists every role and name on the page `/orders`. A dialog has to be open to be seen: `pnpm studio look orders --open "New order"` presses that button first.

### When a step is done

`waitFor` says what has to be true before the next step:

| `waitFor` | |
|---|---|
| `{ "dialog": "New order" }` | This dialog is open |
| `{ "dialogClosed": "New order" }` | It is closed again |
| `{ "text": "Order 1042" }` | Exactly this text is on the page |
| `{ "target": { "role": "row", "contains": "Fern" } }` | This element is on the page |
| `{ "gone": { "role": "option", "name": "Fern" } }` | This element is no longer on the page |
| `{ "path": "/orders/*" }` | The page has this address. `*` is any one part |
| `{ "fieldUpdated": true }` | The field holds the value. For `fill` and `select` |

It has to be something the step itself brings. If it is already true before the step, the studio stops, because it would prove nothing.

### A list that is not a real select

Many apps draw their own lists. Those take two clicks: one opens the list, one chooses.

```json
{ "id": "boat",  "action": "click", "caption": "Choose a boat",
  "target": { "role": "combobox", "name": "Boat" }, "waitFor": { "target": { "role": "option", "name": "Heron" } } },
{ "id": "heron", "action": "click", "joins": true,
  "target": { "role": "option", "name": "Heron" },  "waitFor": { "gone": { "role": "option", "name": "Heron" } } }
```

## Words

| Field | |
|---|---|
| `caption` | What is on the screen. Up to two lines, and one is better |
| `narration` | What the voice says, if it should say more than the caption |
| `chapter` | A short heading beside the caption. It stays until the next one |
| `callout` | A short note next to the element |

## Several steps in one scene

Filling in a form is one thought, not five. Give the first step the caption, and `"joins": true` to the others. `phrase` ties a step to a part of the sentence. Parts end at punctuation:

```json
{ "id": "name",  "action": "fill", "caption": "Write its name, choose its light, then the price" },
{ "id": "light", "action": "select", "joins": true, "phrase": 2 },
{ "id": "price", "action": "fill",   "joins": true, "phrase": 3 }
```

With a voice, each part of the sentence waits for the hand, so no field is named before the cursor gets there. Without a voice the whole caption is on the screen from the start, and `phrase` changes nothing. Set it anyway if the film may get a voice later.

## The camera

| `focus` | |
|---|---|
| `full` | The whole page |
| `target` | Close to this step's element |
| `scene` | One shot that holds every step of the scene |
| `result` | What appeared after the step |

`zoom` goes from 1 to 2. One or two levels per film, between 1.35 and 1.5, look calm. An open dialog is shown whole whenever that is possible. A film starts with the whole page, and comes closer as the first step happens.

`effects` takes `cursor`, `ripple`, `spotlight` and `callout`. `minHoldMs` keeps the picture a little longer after a step.

## The proof

Every value under `expect` has to be readable on the page at the end, together in one place. `37.00` does not pass because the page says `137.00`.

`afterReload` loads the page again and looks a second time. Use it whenever the app saves something. `in` says where to look, if the page is crowded. A `type` other than `shows` runs a proof from your adapter.
