#!/usr/bin/env node
// "Signs in" to a BuildingSwell/docs preview as the one QA role, `reader`. The site is public, so
// there is nothing to sign in to: the script checks that the preview answers and writes an empty
// Playwright storage state, so the QA agents' sign-in step works the same as in the other QA skills.
//
//   node sign-in.mjs <preview URL or host> reader [--out <storage state>]
//
// --out defaults to $BTS_PLAYWRIGHT_SESSION. Prints one JSON line:
// {"ok":true,"role":"reader","preview":"https://…"} or {"ok":false,"code","reason"} (exit 1).
// `code`: `usage`, `no_session_file`, `preview_down` (no answer, or not 200 after about 3 minutes:
// deploy the PR's head as SKILL.md, "Preview", says).
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string" } } });
const done = (result) => {
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
};

const [target, role] = positionals;
if (!target || role !== "reader") {
  done({ ok: false, code: "usage", reason: "node sign-in.mjs <preview URL or host> reader [--out <file>]: the docs have one role, reader" });
}
const preview = (/^https?:\/\//.test(target) ? target : `https://${target}`).replace(/\/+$/, "");
const out = values.out ?? process.env.BTS_PLAYWRIGHT_SESSION;
if (!out) done({ ok: false, code: "no_session_file", reason: "pass --out or set BTS_PLAYWRIGHT_SESSION" });

// A preview answers 503 for a minute or two after a deploy, and a paused one while it wakes.
let last = "no answer";
for (let attempt = 0; attempt < 18; attempt++) {
  try {
    const response = await fetch(`${preview}/`, { redirect: "follow", signal: AbortSignal.timeout(20_000) });
    if (response.ok) {
      writeFileSync(out, `${JSON.stringify({ cookies: [], origins: [] })}\n`, { mode: 0o600 });
      done({ ok: true, role: "reader", preview });
    }
    last = `HTTP ${response.status}`;
  } catch (error) {
    last = error?.name === "TimeoutError" ? "timed out" : String(error?.cause?.code ?? error?.message ?? error);
  }
  await new Promise((resolve) => setTimeout(resolve, 10_000));
}
done({ ok: false, code: "preview_down", reason: `${preview} answered ${last} for about 3 minutes` });
