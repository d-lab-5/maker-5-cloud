import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The label symbols (ADR-0036): every symbol named in three languages, in a
// subcategory, with a path made of SVG path commands only.
const load = (f: string) => JSON.parse(readFileSync(new URL(`../symbols/${f}`, import.meta.url), "utf8"));

for (const [file, prefix, subs] of [
  ["nfc15100.json", "nfc15100/", ["protection", "controls", "outlets", "lighting", "appliances", "metering", "earthing", "other"]],
  ["friendly.json", "friendly/", ["protection", "controls", "outlets", "lighting", "appliances", "metering", "earthing", "other"]],
  ["scenes.json", "scene/", ["christmas", "celebration", "wellness", "cozy", "home", "workshop", "water", "safety", "weather",
    "easter", "halloween", "kitchen", "garden", "children", "storage", "sport", "travel", "media", "animals", "health", "ventilation", "lighting", "switches", "appliances", "network"]],
] as const) {
  test(`${file}: named, sorted and drawable`, () => {
    const { source, symbols } = load(file);
    assert.match(source, /MIT/);
    assert.ok(symbols.length >= 40);
    const ids = new Set<string>();
    for (const s of symbols) {
      assert.ok(s.id.startsWith(prefix) && !ids.has(s.id), s.id);
      ids.add(s.id);
      assert.ok((subs as readonly string[]).includes(s.sub), `${s.id}: ${s.sub}`);
      for (const l of ["en", "de", "fr"]) assert.ok(s.name[l]?.trim(), `${s.id}: ${l}`);
      assert.match(s.d, /^[MmLlHhVvCcSsQqTtAaZz0-9 .,eE+-]+$/, `${s.id}: path`);
    }
  });
}

test("the scenes cover what was asked: Christmas, massage, cozy", () => {
  const { symbols } = load("scenes.json");
  for (const id of ["scene/christmas/christmas-tree", "scene/wellness/massage", "scene/christmas/candle", "scene/cozy/flame"])
    assert.ok(symbols.some((s: { id: string }) => s.id === id), id);
});

test("every NF C 15-100 symbol has its friendly icon, with the same names", () => {
  const norm = load("nfc15100.json").symbols as Array<{ id: string; name: Record<string, string> }>;
  const friendly = new Map((load("friendly.json").symbols as Array<{ twin: string; name: Record<string, string> }>).map((f) => [f.twin, f]));
  for (const n of norm) assert.deepEqual(friendly.get(n.id)?.name, n.name, n.id);
});
