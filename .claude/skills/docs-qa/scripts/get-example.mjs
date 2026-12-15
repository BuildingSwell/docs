#!/usr/bin/env node
// Runs one GET example from a docs page against main's BTS environment with a read-only API key,
// and prints the answer's status and shape (its fields and their types), never the key.
//
//   node "$BTS_CONNECTION_HELPER" exec docs-qa-api-read -- \
//     node get-example.mjs /api/v2/<path>?<query> [--status 200] [--out <file>] [--base <URL>]
//
// The key comes from the environment only: DOCS_QA_API_KEY, which the `docs-qa-api-read` BTS
// connection sets for that one command (DOCS_QA_API_BASE too, when main's environment moves).
// Only GET, and only to a *.test.buildingswell.com host: main's environment is read only.
// Prints one JSON line: {"ok","status","expected","shape","bytes"} or {"ok":false,"code","reason"}.
// `ok` is false when the status isn't --status (200 by default). --out keeps the whole answer.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const MAIN = "https://bswl-qa-seed-20261105.test.buildingswell.com";
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { status: { type: "string", default: "200" }, out: { type: "string" }, base: { type: "string" }, method: { type: "string", default: "GET" } },
});
const done = (result) => {
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
};

if (values.method.toUpperCase() !== "GET") done({ ok: false, code: "not_get", reason: "only GET examples run; a write example is checked against openapi.yaml" });
const [path] = positionals;
if (!path || !path.startsWith("/api/v2/")) done({ ok: false, code: "usage", reason: "get-example.mjs /api/v2/<path>?<query> [--status 200] [--out <file>]" });
const base = (values.base ?? process.env.DOCS_QA_API_BASE ?? MAIN).replace(/\/+$/, "");
let url;
try {
  url = new URL(path, `${base}/`);
} catch {
  done({ ok: false, code: "usage", reason: `not a URL: ${base}${path}` });
}
if (url.protocol !== "https:" || !/\.test\.buildingswell\.com$/.test(url.hostname)) {
  done({ ok: false, code: "wrong_host", reason: `${url.hostname} isn't a BTS environment (*.test.buildingswell.com)` });
}
const key = process.env.DOCS_QA_API_KEY;
if (!key) done({ ok: false, code: "no_key", reason: "DOCS_QA_API_KEY is not set: run it under `exec docs-qa-api-read`" });

/** The answer's fields and their types, an array by its first element, at most 6 levels deep. */
const shape = (value, depth = 0) => {
  if (value === null) return "null";
  if (Array.isArray(value)) return value.length ? [depth < 6 ? shape(value[0], depth + 1) : "…"] : [];
  if (typeof value === "object") return depth < 6 ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v, depth + 1)])) : "object";
  return typeof value;
};

let response;
try {
  response = await fetch(url, { headers: { "x-api-key": key, accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
} catch (error) {
  done({ ok: false, code: "unreachable", reason: `${url.origin} didn't answer (${error?.name === "TimeoutError" ? "timed out" : error?.cause?.code ?? "error"})` });
}
const text = await response.text();
let body = null;
try {
  body = text ? JSON.parse(text) : null;
} catch {
  // Not JSON: its shape is "text".
}
if (values.out) writeFileSync(values.out, text);
const expected = Number(values.status);
done({ ok: response.status === expected, status: response.status, expected, shape: body === null ? (text ? "text" : "empty") : shape(body), bytes: text.length });
