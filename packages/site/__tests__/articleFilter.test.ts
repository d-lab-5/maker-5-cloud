import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesQuery } from "../src/lib/articleFilter.ts";

const a = (name: string, more: Record<string, string> = {}) => ({ name, category: "power/supplies", ...more });

test("a part of a word finds every article that has it", () => {
  const list = [a("AC Adapter 20V/4.5A"), a("AC Adapter 19V/3.42A"), a("USB cable")];
  assert.deepEqual(list.filter((x) => matchesQuery(x, "Ada")).map((x) => x.name), ["AC Adapter 20V/4.5A", "AC Adapter 19V/3.42A"]);
});

test("every word must match, in any field", () => {
  assert.equal(matchesQuery(a("AC Adapter", { manufacturer: "Example Corp" }), "adapter example"), true);
  assert.equal(matchesQuery(a("AC Adapter"), "adapter 12v"), false);
  assert.equal(matchesQuery(a("Thing", { supplierRefs: "x" } as never), ""), true);
});
