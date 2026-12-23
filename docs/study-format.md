# The study and the plan

These files are written by the agent and checked by the studio. You can read and edit all of them. The example in `projects/demo/study/` is complete.

## `study/app.json`

```json
{
  "schemaVersion": 1,
  "summary": "Fernhouse is for a small plant nursery. It keeps a shelf of plants and takes orders.",
  "audience": "The person at the counter, using Fernhouse for the first time.",
  "roles": [],
  "modules": [
    { "id": "orders", "name": "Orders", "why": "This is the daily work." }
  ],
  "leftOut": [
    { "file": "src/app/debug/page.tsx", "reason": "Only for developers" }
  ]
}
```

`modules` are in the order a new user meets them. A role needs `id`, `name`, `can` and `evidence`.

## `study/modules/<module>.json`

```json
{
  "schemaVersion": 1,
  "id": "orders",
  "name": "Orders",
  "purpose": "Who bought what, what it came to, and whether it is packed.",
  "screens": [
    { "path": "/orders", "title": "Orders", "evidence": [{ "file": "public/app.js", "quote": "{ path: /^\\/orders$/, nav: 'orders', draw: ordersPage }" }] }
  ],
  "features": [
    {
      "id": "orders.create",
      "name": "Take an order",
      "does": "Records a sale and lowers the shelf by the same number.",
      "path": "/orders",
      "steps": [
        {
          "do": "Press {{orders.place}}",
          "see": "The page of the new order opens",
          "evidence": [{ "file": "public/pages/orders.js", "quote": "history.pushState(null, '', `/orders/${placed.number}`);" }]
        }
      ],
      "rules": [
        {
          "text": "You cannot sell more than there are on the shelf.",
          "evidence": [{ "file": "server.mjs", "quote": "if (!(quantity > 0) || quantity > plant.quantity)" }]
        }
      ],
      "questions": ["Can an older order be opened from the list?"]
    }
  ]
}
```

- **`file`** is a path inside the app's folder.
- **`quote`** is copied from that file, at least 8 characters. Spaces and line breaks do not have to match. Everything else does.
- **A feature id** starts with its module: `orders.create`.
- **`questions`** do not fail the check. They are printed every time until somebody answers them.

## What `pnpm studio study` checks

- every quote is in its file
- every `{{key}}` is in the app's dictionary
- every `[[Name]]` is in the dictionary, or in the code quoted for that step
- every module in `app.json` has its file, and the other way round
- every file that matches `study.routes` is quoted somewhere, or left out with a reason

## `plan.json`

```json
{
  "schemaVersion": 1,
  "series": [
    {
      "id": "first-day",
      "title": "Your first day",
      "episodes": [
        {
          "id": "first-sale",
          "title": "How do I add a plant and sell it?",
          "result": "A new plant on the shelf, and its first order.",
          "features": ["plants.add", "orders.create"],
          "after": []
        }
      ]
    }
  ],
  "leftOut": [{ "feature": "customers.add", "reason": "Two fields and one button." }]
}
```

`pnpm studio plan` checks that every feature is in an episode or under `leftOut`, that no id is used twice, and that `after` only names earlier episodes. An episode's id is also the name of its folder in `episodes/`.
