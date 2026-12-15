// node --test scripts/check-api-tables.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { cells, checkPage, normalize, skips, specOperations } from "./check-api-tables.mjs";

const SPEC = `# Intake

Every route answers \`403 "Estimates is not enabled for this organization."\` while Estimates is off.

### Operations

| Operation | Method and path | Needs | Answers | Refused with |
| --- | --- | --- | --- | --- |
| Read an estimate's pipeline | \`GET /api/v2/estimate/:id/summary\` | a read of the estimate root | \`200 { value }\` | \`404 "Estimate not found."\` |
| Approve a request | \`POST /api/v2/field-request/:id/approve\` \`{ revision }\` | \`view_requests\` read | \`200\` | \`409 "This request changed since you opened it."\`; \`404 "Request not found."\` |
| Decline a request | \`POST /api/v2/field-request/:id/decline\` \`{ revision, reason }\` | as Approve | \`200\` | as Approve |
| Name a stage | \`PATCH /api/v2/deliverable/:id\` | \`deliverable\` update | \`200\` | \`400 "Cannot change the type of a deliverable"\`; \`400 "The form \\"<name>\\" isn't started."\` |
`;

const page = (rows, extra = "") => `---
title: Example
---

## In the API

Every call needs an authenticated caller, and \`403 "Estimates is not enabled for this organization."\` applies to all of them.

| What you want | Call | Permission | Refused with |
| --- | --- | --- | --- |
${rows.join("\n")}
${extra}
## Related
`;

const specs = [{ text: SPEC, ops: specOperations(SPEC, "intake.md") }];
const errors = (text) => checkPage("concepts/x.mdx", text, specs).filter((f) => f.level === "error").map((f) => f.text);

test("cells keep a | inside backticks", () => {
  assert.deepEqual(cells("| a | `x | y` | b |"), ["a", "`x | y`", "b"]);
});

test("paths match however each side writes them", () => {
  assert.equal(normalize("/api/v2/estimate/:id/summary"), "/estimate/{}/summary");
  assert.equal(normalize("/estimate/{id}/summary?x=1"), "/estimate/{}/summary");
  assert.equal(normalize("/estimate/<estimateId>/summary"), "/estimate/{}/summary");
});

test("an operation's cell that reads 'as Approve' takes Approve's", () => {
  const decline = specs[0].ops.find((op) => op.call === "POST /field-request/{}/decline");
  assert.deepEqual(decline.permissions, ["`view_requests` read"]);
  assert.deepEqual(decline.refusals, ['409 "This request changed since you opened it."', '404 "Request not found."']);
});

test("a row that lists every refusal and permission passes", () => {
  assert.deepEqual(
    errors(page(['| Approve | `POST /field-request/{id}/approve` | `view_requests` read | `409 "This request changed since you opened it."`; `404 "Request not found."` |'])),
    []
  );
});

test("a missing refusal and a missing permission are errors", () => {
  assert.deepEqual(errors(page(['| Approve | `POST /field-request/{id}/approve` | signed in | `404 "Request not found."` |'])), [
    'missing 409 "This request changed since you opened it." (intake.md), or skip it with a reason',
    "missing permission `view_requests` read (intake.md), or skip it with a reason",
  ]);
});

test("a refusal no spec gives is an error, and escaped quotes compare as plain ones", () => {
  assert.deepEqual(
    errors(
      page([
        '| Read the pipeline | `GET /estimate/{id}/summary` | a read | `404 "Estimate not found."`; `404 "No such estimate."` |',
        '| Rename | `PATCH /deliverable/{id}` | `deliverable` update | `400 "Cannot change the type of a deliverable"`; `400 "The form \\"<name>\\" isn\'t started."` |',
      ])
    ),
    ['404 "No such estimate." is in no spec: quote the Contract exactly']
  );
});

test("a skip comment with a reason covers a refusal or a permission", () => {
  const text = page(
    ['| Rename an order | `PATCH /deliverable/{id}` | signed in | none |'],
    '{/* api-check: skip 400 "Cannot change the type of a deliverable" -- an order\'s type is fixed */}\n' +
      '{/* api-check: skip 400 "The form \\"<name>\\" isn\'t started." -- orders have no forms */}\n' +
      "{/* api-check: skip permission `deliverable` update -- shown in the intro */}\n"
  );
  assert.equal(skips(text).length, 3);
  assert.deepEqual(errors(text), []);
});

test("a 'not allowed' row is checked only for the refusal it quotes", () => {
  assert.deepEqual(errors(page(['| Rename directly | `PATCH /deliverable/{id}` | not allowed | `400 "Cannot change the type of a deliverable"` |'])), []);
});

test("a call no named spec has is a warning, not an error", () => {
  const findings = checkPage("concepts/x.mdx", page(["| List | `GET /deliverable` | `deliverable` read | none |"]), specs);
  assert.deepEqual(findings.map((f) => f.level), ["warning"]);
});
