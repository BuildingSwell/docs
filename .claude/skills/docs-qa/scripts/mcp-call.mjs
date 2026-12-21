#!/usr/bin/env node
// Calls one read-only MCP tool on main's BTS environment with the read-only API key, and prints
// the answer's shape (its fields and their types), never the key. For the MCP tool pages: what a
// tool answers, and what an argument like `includeArchived` changes.
//
//   node "$BTS_CONNECTION_HELPER" exec docs-qa-api-read -- \
//     node mcp-call.mjs list
//   node "$BTS_CONNECTION_HELPER" exec docs-qa-api-read -- \
//     node mcp-call.mjs <tool> [--args '<json object>'] [--out <file>] [--base <URL>]
//
// The key comes from the environment only: DOCS_QA_API_KEY, which the `docs-qa-api-read` BTS
// connection sets for that one command (DOCS_QA_API_BASE too, when main's environment moves).
// Only a tool whose readOnlyHint is true, and only on a *.test.buildingswell.com host: main's
// environment is read only. `list` prints the read-only tools' names.
// Prints one JSON line: {"ok","tool","isError","shape","bytes"} or {"ok":false,"code","reason"}.
// `isError` is the tool's own refusal: the call still worked. --out keeps the whole answer.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const MAIN = "https://bswl-qa-seed-20261105.test.buildingswell.com";
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { args: { type: "string", default: "{}" }, out: { type: "string" }, base: { type: "string" } },
});
const done = (result) => {
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
};

const [tool] = positionals;
if (!tool || !/^(list|[a-z][a-z0-9_]*)$/.test(tool)) done({ ok: false, code: "usage", reason: "mcp-call.mjs list | <tool> [--args '<json object>'] [--out <file>]" });
let args;
try {
  args = JSON.parse(values.args);
} catch {
  done({ ok: false, code: "usage", reason: "--args isn't JSON" });
}
if (!args || typeof args !== "object" || Array.isArray(args)) done({ ok: false, code: "usage", reason: "--args must be a JSON object" });
const base = (values.base ?? process.env.DOCS_QA_API_BASE ?? MAIN).replace(/\/+$/, "");
let url;
try {
  url = new URL("/api/v2/mcp", `${base}/`);
} catch {
  done({ ok: false, code: "usage", reason: `not a URL: ${base}` });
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

let nextId = 1;
/** One JSON-RPC call; the answer may come as JSON or as a server-sent event stream. */
const rpc = async (method, params) => {
  const id = nextId++;
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "x-api-key": key, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      redirect: "manual",
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    done({ ok: false, code: "unreachable", reason: `${url.origin} didn't answer (${error?.name === "TimeoutError" ? "timed out" : error?.cause?.code ?? "error"})` });
  }
  const text = await response.text();
  if (response.status !== 200) done({ ok: false, code: "http", status: response.status, reason: `the MCP endpoint answered ${response.status}` });
  const messages = [];
  const chunks = /text\/event-stream/i.test(response.headers.get("content-type") ?? "")
    ? text.split(/\r?\n\r?\n/).map((event) => event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n"))
    : [text];
  for (const chunk of chunks) {
    try {
      const parsed = JSON.parse(chunk);
      messages.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    } catch {
      // Not a JSON message (a partial event): skip it.
    }
  }
  const answer = messages.find((message) => message?.id === id && ("result" in message || "error" in message));
  if (!answer) done({ ok: false, code: "no_answer", reason: `${method} got no JSON-RPC answer` });
  if (answer.error) done({ ok: false, code: "rpc_error", reason: `${method} was refused: ${answer.error.message ?? "error"}` });
  return answer.result;
};

const tools = [];
let cursor;
do {
  const result = await rpc("tools/list", cursor ? { cursor } : {});
  tools.push(...(result?.tools ?? []));
  cursor = result?.nextCursor;
} while (cursor);
const readOnly = tools.filter((candidate) => candidate.annotations?.readOnlyHint === true);
if (tool === "list") done({ ok: true, tools: readOnly.map((candidate) => candidate.name).sort() });

const found = tools.find((candidate) => candidate.name === tool);
if (!found) done({ ok: false, code: "no_tool", reason: `no tool named ${tool}` });
if (found.annotations?.readOnlyHint !== true) done({ ok: false, code: "not_read_only", reason: `${tool} writes: a write tool is checked against its page and the code, never called` });

const result = await rpc("tools/call", { name: tool, arguments: args });
let body = result?.structuredContent ?? null;
if (!body) {
  const text = (result?.content ?? []).filter((item) => item?.type === "text").map((item) => item.text).join("\n");
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
}
const serialized = JSON.stringify(body);
if (values.out) writeFileSync(values.out, `${JSON.stringify(body, null, 2)}\n`);
done({ ok: true, tool, isError: result?.isError === true, shape: shape(body), bytes: serialized?.length ?? 0 });
