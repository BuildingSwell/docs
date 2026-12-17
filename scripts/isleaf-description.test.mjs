// node --test scripts/isleaf-description.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").split("\n");

const yamlHits = () => {
  const lines = read("openapi.yaml");
  const hits = [];
  lines.forEach((line, i) => {
    if (!/^\s*isLeaf:\s*$/.test(line)) return;
    const next = lines.slice(i + 1, i + 8).find((l) => /^\s*description:/.test(l));
    hits.push(next ?? "");
  });
  return hits;
};

const mdxHits = () => read("resources/deliverable.mdx").filter((l) => l.startsWith("| `isLeaf` |"));

test("isLeaf is described in openapi.yaml and deliverable.mdx", () => {
  assert.ok(yamlHits().length >= 2);
  assert.ok(mdxHits().length >= 1);
});

test("every isLeaf description says a direct child is a stage", () => {
  for (const text of [...yamlHits(), ...mdxHits()]) {
    assert.ok(text.includes("direct child is a `stage`"), text);
    assert.ok(text.includes("whatever the node's own type") || text.includes("whatever the node''s own type"), text);
    assert.ok(!text.includes("a phase, a component, or an order"), text);
    assert.ok(!text.includes("when the node has no children"), text);
  }
});
