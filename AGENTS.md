# Writing these docs

This Mintlify site, served at api.buildingswell.com, documents the BuildingSwell public API and the MCP endpoint, both at `https://app.buildingswell.com/api/v2`. Two kinds of reader use every page: a developer connecting their system, and an AI agent reading the Markdown copy (`<page>.md`), `llms.txt` or the docs MCP. Write so both can act without guessing.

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

The sections below are the whole format. For a worked page, read `concepts/stage.mdx` on the branch `docs/example-stage-concept-page` (`git show origin/docs/example-stage-concept-page:concepts/stage.mdx`): copy its shape, not its facts, some of which QA found wrong. In order:

1. Frontmatter `title` and `description`. The description is one line saying what the page answers; `llms.txt` uses it.
2. Two or three sentences: what it is in shop terms, and which API records carry it.
3. **Words we use:** a table of the API name, the label in the app, and what it means.
4. **How it fits:** a small diagram or the nesting, only when the concept has a shape.
5. **Rules:** one `###` heading per rule, the rule in plain words, then its refusal in code: `409 "Stage with that name already exists"`. A rule that breaks what most ERP systems do gets a `<Note>`.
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
12. Each "In the API" row lists every permission the call needs and every refusal the spec's Contract gives for it. A refusal or permission that can't apply to the page's subject (a stage-only refusal of a call the Order page shows) is skipped in the page, with its reason, as `{/* api-check: skip 400 "<message>" -- <why it can't happen here> */}` or `{/* api-check: skip permission `<name>` <verb> -- <why> */}`. `scripts/check-api-tables.mjs` checks both (below).
13. Every response in an example is a real answer, never one written from reading the code. A GET example's response is what the call answers on main's BTS environment (below): keep only fields it returns (you may leave some out) and put placeholders for ids. A write example is never run on main, so its response is copied from the GET that answers the same shape (a create that answers the record's context takes the context GET's answer). A field that neither a real answer nor `openapi.yaml` has never appears. A write with no GET of the same shape shows no response: one line says what it answers, its status and either every field the route returns or a few named as "among them".
14. The spec is where a page starts; the server code on BuildingSwell/buildingswell's main is where every claim is checked, and it wins over `openapi.yaml`, which lags it. Where the spec and the code disagree, state neither: name the disagreement in the PR description for a spec fix.
15. A permission says where the caller gets it. Check it in `packages/shared/src/permissions/composite-permissions.ts`: reading a request or an estimate is `deliverable` read that only **View requests**, or **Manage estimates** and **View budgets**, grant, never Orders read, so the row names the module. A call that reads the row, its parent or a route as the caller needs that read too. Every read of a `deliverable` also needs **Departments** read, or it answers `403 "No shop access"` unless the role's `deliverable` read names its departments, and **Projects** read decides which rows in a project the caller sees (`packages/server/src/features/deliverable/authorization-filters.ts`): without it a role reads only the rows with no project (routes, overheads, phase templates and orders with no project), so a list, count or query leaves the rest out and a read by id answers what that call answers for a row outside the caller's read rows. The Orders, request and estimate modules include both; **Routes**, **Template Phases** and **Overhead** include only Departments, which is all their rows need, so their rows don't ask for Projects.
16. A refusal said to cover every call covers only the calls its guard is mounted on (`packages/server/src/app/routes/v2.routes.ts`): the Estimates and Field requests switches guard `/estimate` and `/field-request`, not `/deliverable`. Say "every `/estimate` call", not "every call".
17. A rule names the calls that enforce it. Before writing that something can't happen, find every call that could make it happen (the plain create and edit, the concepts create and edit, create from a route, the record's own commands) and say which of them refuse it. A rule only one call enforces says so.
18. A record whose `type` changes says so where it is listed: a request or an estimate becomes an `order` when approved or won, so a list by `type` drops it, and the page names the field that still finds it (`computed.intakeOrigin`).
19. Each term in **Words we use** gives the field it lives on in the API (`data.estimate.status`, not only "status"), and which reads return it when not every read does (`risk` comes from the concepts reads; `GET /deliverable` answers `alertType`).
20. Every write in **Common tasks** ends with its answer: the status and the body, as rule 13 says.
21. Every field a page sends, in an example or in a sentence ("send `originTemplateId`"), is one the route's schema on main accepts: the `validateRequest` body or query, or for `PATCH /deliverable/{id}` the model's create schema made partial, which drops an unknown field and answers 200 having done nothing. A field name is never taken from the spec's prose: "given a route" is `originTemplateId`, not `routeId`. Every example authenticates with `X-API-Key`; `/api/v2` takes no `Authorization: Bearer`. The one Bearer surface is SCIM at `/api/scim/v2`, with a SCIM token, on the SCIM guide only.
22. A refusal for an id the caller can't reach is the one that call gives, never one sentence for all: a read answers `404`, a call that checks update on the row first (`PATCH /deliverable/{id}`, rename, `route-apply` with `dryRun`) answers `403 "Access denied: 'update' not permitted on this deliverable"`, and the concepts calls answer `400 "Deliverable \"<id>\" not found"`.

## Checks before a PR

Run all of these before each push; nothing else runs them, and Code Review runs them again.

```bash
npx mint@4.3.164 validate
npx mint@4.3.164 broken-links --check-anchors   # --check-anchors: a #section link must match a heading

# The spec files, fetched outside this repository's code, then the "In the API" check with no token
mkdir -p ../spec && gh api 'repos/BuildingSwell/buildingswell/contents/spec/domain?ref=main' --jq '.[].name' |
  while read -r f; do gh api "repos/BuildingSwell/buildingswell/contents/spec/domain/$f?ref=main" \
    -H 'Accept: application/vnd.github.raw' > "../spec/$f"; done
env -u GH_TOKEN -u GITHUB_TOKEN node scripts/check-api-tables.mjs --spec-dir ../spec \
  --spec <the spec files the BUFI page names> --changed origin/<the PR's base>
```

`check-api-tables.mjs` checks the rows against the spec's Contract only, counting a refusal the Contract gives in its "Answers" cell (a `409` prompt) as well as in "Refused with", and a refusal quoted with or without its error code. Rules 14 to 22 are checked by reading the server code on main: what each call checks, where its guard is mounted, which permission module grants its read, and what it answers.

**Examples.** Run every GET example on a page you change against main's BTS environment, and build its response example from the answer (rule 13). The read-only key is the BTS connection `docs-qa-api-read`; it reaches only the script, never you:

```bash
node "$BTS_CONNECTION_HELPER" exec docs-qa-api-read -- \
  node .claude/skills/docs-qa/scripts/get-example.mjs '/api/v2/<path>?<query>' --out ../ex-<n>.json
```

It sends only GET, prints the answer's status and shape, and `--out` keeps the whole answer. Take an id for a `<placeholder>` from the list it comes from first (`/api/v2/stage?pageSize=1`). A GET that answers 403 because the key lacks a permission, or a list that is empty on main, is not a reason to guess: say in the PR description which response you couldn't check.

An MCP tool page's answers come from calling the tool, read-only tools only, with the same key: `node "$BTS_CONNECTION_HELPER" exec docs-qa-api-read -- node .claude/skills/docs-qa/scripts/mcp-call.mjs <tool> --args '<json object>' --out ../mcp-<n>.json` (`list` names the read-only tools). It refuses a tool that writes, so a write tool's page is checked against the code.

A PR gets a preview on the BTS project "BSWL Docs", built from `Dockerfile.preview` and started by hand.
