import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TOOLS } from "./tools";

// The connector card's list (packages/site/src/lib/mcpScope.ts) names every tool, and only those.
test("the site's list of the connector's tools is the server's, and marks the writing ones", () => {
  const site = readFileSync(fileURLToPath(new URL("../../../../packages/site/src/lib/mcpScope.ts", import.meta.url)), "utf8");
  const listed = [...site.matchAll(/\{ name: "([a-z_]+)"[^}]*\}/g)];
  const names = listed.map((m) => m[1]).sort();
  assert.deepEqual(names, TOOLS.map((t) => t.name).sort());
  for (const [entry, name] of listed) {
    const tool = TOOLS.find((t) => t.name === name)!;
    assert.equal(/writes: true/.test(entry), !tool.annotations.readOnlyHint, `${name}: writes`);
  }
});
