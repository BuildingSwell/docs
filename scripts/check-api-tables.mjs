#!/usr/bin/env node
// Checks each page's "In the API" table against the spec's Contract, AGENTS.md rule 12: every
// call a row names must list every permission and every refusal the spec's Operations table gives
// for it, and every refusal a page quotes must be one some spec gives.
//
//   node scripts/check-api-tables.mjs --spec-dir <dir> [--spec deliverables,intake] \
//     [--changed <base ref>] [page.mdx ...]
//
// --spec names the spec files the page is written from (the BUFI page names them); only their
// operations are matched, while a quoted refusal may come from any file in --spec-dir.
// A refusal or permission that can't apply to the page's subject (a stage-only refusal of a call
// an Order page shows, say) is skipped with a comment in the page, which Code Review judges:
//   {/* api-check: skip 400 "Cannot change the type of a deliverable" -- an order's type is fixed */}
//   {/* api-check: skip permission `item` update -- only when the order has purchase lines */}
// A row whose Permission cell says "not allowed" only shows a refusal, and is checked for that.
// A refusal the code raises but no spec gives is declared with the file that raises it:
//   {/* api-check: code 403 "No shop access" -- packages/server/src/features/deliverable/authorization-filters.ts */}
//
// --spec-dir holds spec/domain/*.md from BuildingSwell/buildingswell's main. It reads no network
// and needs no token, so it runs with every token unset. Fetch the files first, outside this
// repository's code, for example:
//   mkdir -p ../spec && gh api 'repos/BuildingSwell/buildingswell/contents/spec/domain?ref=main' \
//     --jq '.[].name' | while read -r f; do gh api "repos/BuildingSwell/buildingswell/contents/spec/domain/$f?ref=main" \
//     -H 'Accept: application/vnd.github.raw' > "../spec/$f"; done
// Pages: the ones named, else with --changed the .mdx files changed since that ref, else every
// page under concepts/ and guides/. Prints one line per finding; exits 1 on an error.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const METHOD = "GET|POST|PUT|PATCH|DELETE";
const CALL = new RegExp(`\\b(${METHOD}) (/[^\\s\`'"|,;)]*)`, "g");
// A refusal may carry its error code between the status and the message: `409 ROUTE_MATERIALS_PROMPT "…"`.
const REFUSAL = /\b([45]\d\d) (?:[A-Z][A-Z0-9_]+ )?"((?:[^"\\]|\\.)*)"/g;
const PERMISSION = /`([a-z][a-z0-9_]*)` (read|create|update|delete|archive)\b/g;

/** One table row's cells. A `|` inside backticks belongs to the cell. */
export function cells(line) {
  const out = [];
  let cell = "";
  let code = false;
  for (const ch of line.trim().replace(/^\|/, "").replace(/\|$/, "")) {
    if (ch === "`") code = !code;
    if (ch === "|" && !code) {
      out.push(cell.trim());
      cell = "";
    } else {
      cell += ch;
    }
  }
  out.push(cell.trim());
  return out;
}

/** A path as both sides write it: no /api/v2, no query, every parameter `{}`. */
export function normalize(path) {
  return path
    .replace(/^\/api\/v2(?=\/)/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .split("/")
    .map((part) => (/^(:\w+|\{[^}]*\}|<[^>]*>)$/.test(part) ? "{}" : part.toLowerCase()))
    .join("/");
}

export const calls = (text) => [...text.matchAll(CALL)].map(([, method, path]) => `${method} ${normalize(path)}`);
/** A refusal as `400 "message"` (any error code dropped), with the page's escaped quotes (`\\"`) read as plain ones. */
const unescape = (text) => text.replace(/\\"/g, '"');
export const refusals = (text) => [...text.matchAll(REFUSAL)].map(([, status, message]) => `${status} "${unescape(message)}"`);
export const permissions = (text) => [...text.matchAll(PERMISSION)].map(([, name, verb]) => `\`${name}\` ${verb}`);

/** Every markdown table in `text`: its header cells and its rows' cells. */
function tables(text) {
  const found = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].trim().startsWith("|") || !/^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) continue;
    const header = cells(lines[i]);
    const rows = [];
    let j = i + 2;
    for (; j < lines.length && lines[j].trim().startsWith("|"); j++) rows.push(cells(lines[j]));
    found.push({ header, rows, line: i + 1 });
    i = j - 1;
  }
  return found;
}

const column = (header, pattern) => header.findIndex((name) => pattern.test(name));

/**
 * The operations of one spec file: each call its "Method and path" cell names, with the
 * permissions its "Needs" cell gives and the refusals its "Refused with" cell gives. A cell that
 * reads "as <Operation>" takes that row's cell (the spec writes "as Approve").
 */
export function specOperations(text, file) {
  const ops = [];
  for (const { header, rows } of tables(text)) {
    const at = { op: column(header, /^operation/i), call: column(header, /method and path/i), needs: column(header, /^needs/i), refused: column(header, /refused/i), answers: column(header, /^answers/i) };
    if (at.call < 0 || at.refused < 0) continue;
    const resolve = (row, index, seen = new Set()) => {
      const cell = row[index] ?? "";
      const as = /^as (?:the |a |an )?([\w' -]+?)\s*(?:$|[;,.(])/i.exec(cell);
      if (!as || refusals(cell).length || permissions(cell).length || at.op < 0) return cell;
      const name = as[1].toLowerCase();
      const target = rows.find((other) => other !== row && !seen.has(other) && other[at.op]?.toLowerCase().startsWith(name));
      if (!target) return cell;
      seen.add(row);
      return `${cell} ${resolve(target, index, seen)}`;
    };
    for (const row of rows) {
      const needs = at.needs < 0 ? "" : resolve(row, at.needs);
      // A refusal the Answers cell gives (a 409 prompt, say) counts like one in "Refused with".
      const refused = `${resolve(row, at.refused)} ${at.answers < 0 ? "" : resolve(row, at.answers)}`;
      for (const call of calls(row[at.call] ?? "")) {
        ops.push({ call, file, operation: row[at.op] ?? "", permissions: permissions(needs), refusals: refusals(refused) });
      }
    }
  }
  return ops;
}

/** The "In the API" section of a page: the text before its table, and each row with its calls. */
export function apiRows(text) {
  const start = text.search(/^## In the API\s*$/m);
  if (start < 0) return null;
  const rest = text.slice(start);
  const end = rest.slice(1).search(/^## /m);
  const section = end < 0 ? rest : rest.slice(0, end + 1);
  const [table] = tables(section);
  if (!table) return { intro: section, rows: [] };
  const intro = section.split("\n").slice(0, table.line - 1).join("\n");
  const at = { call: column(table.header, /call/i), permission: column(table.header, /permission/i) };
  const rows = table.rows.map((row) => ({
    text: row.join(" | "),
    calls: calls(row[at.call] ?? row.join(" ")),
    permission: at.permission < 0 ? "" : row[at.permission] ?? "",
  }));
  return { intro, rows };
}

/** What a page skips on purpose: each `api-check: skip …` comment's refusal or permission, as written. */
export const skips = (text) =>
  [...text.matchAll(/api-check:\s*skip\s+(.+?)\s+--\s*[^*]+\*\//g)].map(([, what]) => what.replace(/^permission\s+/, "").trim());

/**
 * Refusals the page quotes from the server code rather than the spec (AGENTS.md rule 14), each
 * declared once with the file that raises it, which Code Review checks:
 *   {/* api-check: code 403 "No shop access" -- packages/server/src/features/deliverable/authorization-filters.ts *\/}
 */
export const codeRefusals = (text) =>
  [...text.matchAll(/api-check:\s*code\s+(.+?)\s+--\s*([^*]+?)\s*\*\//g)].flatMap(([, what, where]) =>
    /packages\/(server|shared)\//.test(where) ? refusals(what) : []
  );

/**
 * The findings for one page: errors, and warnings for calls no spec operation names. `specs` are
 * the files the page is written from; `everySpec` is every spec's text, for quoted refusals.
 */
export function checkPage(page, text, specs, everySpec = specs.map((spec) => spec.text).join("\n")) {
  const findings = [];
  const seen = new Set();
  const add = (finding) => {
    const key = `${finding.call}\0${finding.text}`;
    if (!seen.has(key)) {
      seen.add(key);
      findings.push({ page, ...finding });
    }
  };
  const api = apiRows(text);
  if (!api) return findings;
  const known = unescape(everySpec);
  const fromCode = new Set(codeRefusals(text));
  const skipped = skips(text);
  // A skip names one whole refusal, so its inner quotes may go unescaped, as the "missing" line prints
  // them: skip 400 "QC template "<id>" not found". On 22 Dec 22 of a draft's skips were written so.
  const skippedRefusals = skipped
    .map((what) => /^([45]\d\d) (?:[A-Z][A-Z0-9_]+ )?"(.*)"$/.exec(what))
    .filter(Boolean)
    .map(([, status, message]) => `${status} "${unescape(message)}"`);
  const byCall = new Map();
  for (const spec of specs) for (const op of spec.ops) byCall.set(op.call, [...(byCall.get(op.call) ?? []), op]);
  for (const row of api.rows) {
    const raw = `${api.intro}\n${row.text}\n${skipped.join("\n")}`;
    const covered = unescape(raw);
    // Read from the escaped text, so a message with \" inside stays whole.
    const coveredRefusals = new Set([...refusals(raw), ...skippedRefusals]);
    const refusalOnly = /\bnot allowed\b/i.test(row.permission);
    for (const call of row.calls) {
      const ops = byCall.get(call);
      if (!ops) {
        add({ level: "warning", call, text: "no operation in the named specs has this call; check it against the server by hand" });
        continue;
      }
      if (refusalOnly) continue;
      for (const op of ops) {
        for (const refusal of op.refusals) {
          if (!coveredRefusals.has(refusal)) add({ level: "error", call, text: `missing ${refusal} (${op.file}), or skip it with a reason` });
        }
        if (/^as /i.test(row.permission.trim())) continue;
        for (const permission of op.permissions) {
          if (!covered.includes(permission)) add({ level: "error", call, text: `missing permission ${permission} (${op.file}), or skip it with a reason` });
        }
      }
    }
    for (const refusal of refusals(row.text)) {
      if (!known.includes(refusal.slice(5, -1)) && !fromCode.has(refusal)) add({ level: "error", call: row.calls[0] ?? "", text: `${refusal} is in no spec: quote the Contract exactly, or declare it with api-check: code and the file that raises it` });
    }
  }
  return findings;
}

function pagesToCheck(root, values, positionals) {
  if (positionals.length) return positionals;
  if (values.changed) {
    return execFileSync("git", ["diff", "--name-only", "--diff-filter=AM", `${values.changed}...HEAD`, "--", "*.mdx"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
  }
  return ["concepts", "guides"].flatMap((dir) => {
    try {
      return readdirSync(join(root, dir)).filter((name) => name.endsWith(".mdx")).map((name) => `${dir}/${name}`);
    } catch {
      return [];
    }
  });
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "spec-dir": { type: "string" }, spec: { type: "string" }, changed: { type: "string" } },
  });
  const root = process.cwd();
  if (!values["spec-dir"]) {
    console.error("usage: check-api-tables.mjs --spec-dir <dir with spec/domain/*.md> [--changed <base ref>] [page.mdx ...]");
    process.exit(2);
  }
  const dir = values["spec-dir"];
  const all = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const text = readFileSync(join(dir, name), "utf8");
      return { name, text, ops: specOperations(text, name) };
    });
  if (!all.some((spec) => spec.ops.length)) {
    console.error(`no Operations table in ${dir}: is it spec/domain from buildingswell?`);
    process.exit(2);
  }
  const named = values.spec ? values.spec.split(",").map((name) => name.trim().replace(/\.md$/, "") + ".md") : null;
  const missing = (named ?? []).filter((name) => !all.some((spec) => spec.name === name));
  if (missing.length) {
    console.error(`not in ${dir}: ${missing.join(", ")}`);
    process.exit(2);
  }
  const specs = named ? all.filter((spec) => named.includes(spec.name)) : all;
  const everySpec = all.map((spec) => spec.text).join("\n");
  const pages = pagesToCheck(root, values, positionals);
  const findings = pages.flatMap((page) => checkPage(relative(root, join(root, page)), readFileSync(join(root, page), "utf8"), specs, everySpec));
  for (const f of findings) console.log(`${f.level}: ${f.page}: ${f.call}: ${f.text}`);
  const errors = findings.filter((f) => f.level === "error").length;
  console.log(`${pages.length} page(s), ${errors} error(s), ${findings.length - errors} warning(s)`);
  // exitCode, not an exit call: on Linux, exiting at once cuts a piped stdout past ~120 KB, and
  // the docs agent's check then never sees the summary.
  process.exitCode = errors ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
