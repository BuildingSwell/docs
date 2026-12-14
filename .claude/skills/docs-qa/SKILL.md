---
name: docs-qa
description: How to QA a BuildingSwell/docs pull request on its BTS preview (docs-pr-N on the "BSWL Docs" project) - deploy the PR's head yourself (the project has no GitHub webhook), the one role (a reader, no sign-in), what to check on each changed page (it renders, the page format AGENTS.md sets, rules and refusals against the spec files the BUFI names, fields against openapi.yaml and the server, links, the writing rules), the bug bar, what to capture, and the brief. The BTS "QA PR Preview" template's agents follow it; use it too when checking a docs preview by hand.
---

# QA on a docs preview

BuildingSwell/docs is the Mintlify site of the public API at api.buildingswell.com. Its PRs get a
preview on BTS (test.buildingswell.com), project **BSWL Docs**
(`f7ce6579-d3f4-4ae4-8256-d0d52412c95d`, team Building Swell): a static export of the site built
from `Dockerfile.preview` with a pinned `mint`, served on port 3000. There is no server, no database
and no sign-in. Production still publishes through Mintlify when a PR merges into `main`.

The QA agents run this skill **from the default branch**, never from the PR.

## Preview

The project has **no GitHub webhook**, by decision: nothing deploys on a push or when a PR opens.
QA deploys every head it tests itself.

1. Look first: `bts_list_environments` on the project, the environment whose `branchName` is the
   PR's head branch. Its `previewUrl` is the preview, and `repoRefs[0].commitSha` is the commit it
   serves. It must serve HEAD_SHA.
2. One that serves another commit, with nothing building: `bts_trigger_deploy` with `projectId`
   above, `branch` the PR's head branch and `commitSha` HEAD_SHA, and **no `name`**: `name` is a
   subdomain that must be unique, so passing it again can make a second environment or fail. The
   preview stays that environment's `previewUrl`.
3. None for the branch: the same call with `name` `docs-pr-<N>` as well. Then list the
   environments again and take the new one's `previewUrl`
   (`docs-pr-<N>.test.buildingswell.com`).
4. A build takes a few minutes (`mint export`, then the image). Wait for it, checking every minute
   for up to 15. Right after a deploy the preview answers 503 for a minute or two: retry before
   calling it down. A `paused` environment wakes on a new deploy.
5. A build that fails in `mint export` on the PR's own content (an MDX error, a bad `docs.json`) is
   the PR's bug: report it with the build log's last lines (`bts_get_deployment_logs`). A build
   that fails outside the content (a node, the registry, a timeout) is a redeploy, at most twice.

BTS gives `previewUrl` without a scheme: the preview is `https://<previewUrl>`, and that is the link
the brief and the PR comment carry. Never deploy another branch to this project, and never reset
anything: there is no database.

## Roles and sign-in

| Role | Who |
|---|---|
| `reader` | Anyone: the site is public. A developer connecting their system, or an agent reading the pages. |

Plan one area, `reader`. Signing in is the same command as in the other QA skills, for the same
flow, and it holds no credential:

```bash
node "$QA/scripts/sign-in.mjs" <preview URL or host> reader
```

It checks that the preview answers, writes an empty session to `$BTS_PLAYWRIGHT_SESSION` (or
`--out`) and prints `{"ok":true,"role":"reader","preview":…}`; then `browser_close`. On
`{"ok":false,"code":"preview_down",…}` wait and deploy as **Preview** says. There is nobody to
confirm you are.

## What to check

Take the pages from the PR's diff: each `.mdx` it adds or changes, the `docs.json` entries it adds,
and the `openapi.yaml` operations it changes. A page lives at its path without `.mdx`
(`concepts/stage.mdx` is `/concepts/stage`). The rules are the docs' `AGENTS.md` **on the PR's base
branch**; the BUFI page says which pages and which spec files.

1. **It renders.** Each changed page opens with no MDX error, no raw `{/* … */}` or component
   tag, its tables, code blocks and `<Note>`s drawn, and in the sidebar where `docs.json` puts it.
   A new page reached only by URL is a bug.
2. **The format.** The kind of page and its sections, in the order `AGENTS.md` sets (for a concept
   page: the frontmatter description, two or three sentences, **Words we use**, **How it fits**
   when it has a shape, **Rules** with each refusal in code, **Common tasks**, **In the API**,
   **Related**). A section missing or out of order is a P2.
3. **True to its sources.** Every term, rule and refusal against the `spec/domain` files the BUFI
   page names, on BuildingSwell/buildingswell's main
   (`gh api 'repos/BuildingSwell/buildingswell/contents/spec/domain/<file>.md?ref=main' -H
   'Accept: application/vnd.github.raw'`): a rule the spec doesn't hold, or holds as Open, a
   refusal whose status or message differs from the Contract, is a P1, since a customer builds on
   it. Every path, method, field and permission against `openapi.yaml` in the PR and the server's
   routes on buildingswell's main: one that doesn't exist, or is named differently, is a P1.
4. **The writing rules** in `AGENTS.md`: no BUFI numbers, Notion links, people's names, spec slugs,
   or "v1" and "v2" in prose; second person, sentence-case headings, the API name beside the app's
   label; no em dashes; nothing a reader needs in a collapsed accordion or a second tab. Each break
   is a P2; a lone typo is a P3.
5. **Links.** Every link on a changed page opens: inside the site on the preview, outside it with
   a 200. Code Review ran `npx mint@4.3.164 validate` and `broken-links` on this head; read its
   result in its review. To run them again yourself, run them in the PR's checkout with no token in
   their environment, since they read the PR's content: `env -u GH_TOKEN -u GITHUB_TOKEN npx -y
   mint@4.3.164 broken-links`. An error from either is a P2.
6. **Examples.** Each request matches its `openapi.yaml` operation (method, path, parameters, body
   fields), and each response shows only fields the operation returns. QA holds no API key for
   main's BTS environment and must not write there, so the examples aren't run: say so under
   notTested, as `needs_tooling` ("an API key for main's environment to run the examples").
7. **Widths.** A new page at desk 1440×900 and phone 375×812: a table or code block that pushes
   the page sideways is a P2.

A docs page is never New UI (`New UI: no`): it changes no screen of the app.

**Whose bug it is.** A problem the base branch already has, in a page the PR doesn't change, is
pre-existing: read the same file on the base (`git show origin/<base>:<path>`) or the live page on
api.buildingswell.com for main. Search and the assistant are Mintlify's hosted features and don't
work on a static export: never a bug.

## Capture

- Desk 1440×900; phone 375×812 for a new page.
- The top of each changed page, and each bug where it shows. Wait for the content, not the frame.
- Nothing to hide: the site shows no personal data.

## Brief

The PR's row in the Notion **QA** database (on the page "QA briefs") is the brief, as for every
repository: its title `#<N> · <the change in plain words>`, `Repo` docs, icon 🧪. **The change in 1
minute** says what a developer can now read and where (the page's path on the preview), with 1 to
3 screenshots. In the toggle: the pages the PR changes, the spec files and the BUFI page they were
checked against, and the **QA plan**, one row a check (the page, the check, what should be there).
Each check is a test case in **QA test cases** with product area `Integrations`.
