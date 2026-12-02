import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLab, labsOf, outsideLab } from "./labs";

// ADR-0034: an electronics lab and a general lab offer different categories.
const tenants: Record<string, { id: string; name: string; lab?: string }> = {
  "t-electronics1": { id: "t-electronics1", name: "Bench" },
  "t-general1234": { id: "t-general1234", name: "Workshop", lab: "general" },
};
const lookup = async (id: string) => tenants[id] ?? null;

test("each lab keeps its own categories; tools and fasteners are in both", () => {
  assert.deepEqual(outsideLab("general", ["plumbing/pipes", "tools/hand", "mechanical/fasteners", "sensors/motion"]), ["sensors/motion"]);
  assert.deepEqual(outsideLab("electronics", ["controllers/mcu", "consumables/solder", "woodwork/panels"]), ["woodwork/panels"]);
});

test("an article in the other lab's category is refused, with the reason", async () => {
  await assert.rejects(checkLab("t-general1234", ["components/passives"], lookup), /general lab: components\/passives/);
  await assert.rejects(checkLab("t-electronics1", ["plumbing/valves"], lookup), /electronics lab/);
  await checkLab("t-general1234", ["installation/protection", undefined], lookup);
  await checkLab("t-electronics1", ["sensors"], lookup);
  await checkLab("t-electronics1", [], lookup);
  assert.deepEqual(await labsOf(Object.keys(tenants), lookup), { "t-electronics1": "electronics", "t-general1234": "general" });
});
