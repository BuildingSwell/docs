# Writing these docs

This Mintlify site documents the BuildingSwell v2 public API and the MCP endpoint at api.buildingswell.com. Two kinds of reader use every page: a developer connecting their system, and an AI agent reading the Markdown copy (`<page>.md`), `llms.txt` or the docs MCP. Write so both can act without guessing.

How-to for people using the app lives in the Featurebase help center, not here.

## Where content comes from

- **Words and rules:** `spec/domain/<domain>.md` in BuildingSwell/buildingswell. Use its Terms (the "Meaning" and "Shown as" columns), its Locked rules and its Contract. Never invent a rule, and never publish what a spec marks Open, its Questions, its Judgment calls, its Sources or its slugs.
- **Routes and fields:** the server code at the commit being documented, limited to the public routes this site covers. Internal workflow commands, public-delivery token routes, preview and trace helpers stay out until they are promoted.
- **Refusals:** status and message exactly as the spec's Contract gives them.

## Kinds of page

| Kind              | Folder           | Job                                                                    |
| ----------------- | ---------------- | ---------------------------------------------------------------------- |
| Concept           | `concepts/`      | What a thing is, its words, its rules, common tasks, and the calls     |
| Guide             | `guides/`        | One job across concepts: querying, archiving, starting an order        |
| Resource          | `resources/`     | One resource's fields and endpoints                                    |
| API reference     | `openapi.yaml`   | Generated per endpoint; kept in step with `docs.json`                  |

Don't mix them: a concept page explains, a guide does one job, a reference lists.

## The concept page

`concepts/stage.mdx` is the example. In order:

1. Frontmatter `title` and `description`. The description is one line saying what the page answers; `llms.txt` uses it.
2. Two or three sentences: what it is in shop terms, and which API records carry it.
3. **Words we use:** a table of the API name, the label in the app, and what it means.
4. **How it fits:** a small diagram or the nesting, only when the concept has a shape.
5. **Rules:** one `###` heading per rule, the rule in plain words, then its refusal in code: `409 "Stage with that name already exists."`. A rule that breaks what most ERP systems do gets a `<Note>`.
6. **Common tasks:** a verb-phrase heading each, with a full request and its response. Placeholders look like `<stageId>`.
7. **In the API:** a table of what you want, the call, the permission and what it's refused with.
8. **Related:** links to the resource page and guides.

## Writing rules

1. The first two sentences answer the page's question.
2. Each page stands alone: name the resource and its `type` in the text. Never "as above".
3. Rules are sentences; refusals are exact.
4. Show the API name and the app's label side by side.
5. Every example runs as written against main's BTS environment.
6. Nothing a reader needs sits in a collapsed accordion or a second tab.
7. No BUFI numbers, Notion links, people's names, spec slugs, or "v1" and "v2" in prose.
8. Second person, present tense, sentence-case headings, UI labels in **bold** exactly as the app shows them.
9. No em dashes. US spelling.
10. Every page reads at 375 px and at 1440 px. A diagram's text stays legible on a phone: keep it to a few nodes, split it, or let it scroll in its box. A wide table scrolls with nothing cut off, and no label sits on top of another.
11. A rule keeps the spec's conditions: when it applies and when it doesn't. A rule the spec marks Open is never written as settled.
12. Each "In the API" row lists every permission the call needs and every refusal the spec's Contract gives for it.

## Checks before a PR

```bash
npx mint@4.3.164 validate
npx mint@4.3.164 broken-links
```

A PR gets a preview on the BTS project "BSWL Docs", built from `Dockerfile.preview` and started by hand.
