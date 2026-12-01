import { test } from "node:test";
import assert from "node:assert/strict";
import { CONNECTOR_LIST } from "../../core/src/connectors.generated.ts";
import { FACES, bounds, scaleBar } from "../src/lib/connectorFaces.ts";

// ADR-0029: every connector the ontology lists has a face drawn, and nothing else does.
test("every connector has a face, to scale, and each face is a connector", () => {
  const codes = CONNECTOR_LIST.filter((c) => c.group).map((c) => c.code);
  assert.deepEqual(codes.filter((c) => !FACES[c]), [], "missing faces");
  assert.deepEqual(Object.keys(FACES).filter((c) => !codes.includes(c)), [], "faces for no connector");
  for (const [code, f] of Object.entries(FACES)) {
    const [, , w, h] = bounds(f);
    // a smart card is the widest: a bank card, 85.6 mm
    assert.ok(w > 1 && w < 90 && h > 1 && h < 70, `${code}: ${w} × ${h} mm`);
    assert.ok(f.parts.every((p) => (p.t === "p" ? p.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) : true)), code);
    assert.ok(f.size.length > 0, code);
  }
  assert.equal(scaleBar(60), 20);
  assert.equal(scaleBar(4), 2);
});

test("the two 5.5 mm barrels differ where they differ: the bore", () => {
  const bore = (code: string) => FACES[code].parts.filter((p) => p.t === "c" && p.f === "hole").map((p) => (p as { d: number }).d)[0];
  assert.equal(bore("barrel-55-21"), 2.1);
  assert.equal(bore("barrel-55-25"), 2.5);
});

test("details name real connectors; numbered pins sit on the drawing", async () => {
  const { DETAILS } = await import("../src/lib/connectorDetails.ts");
  const codes = CONNECTOR_LIST.filter((c) => c.group).map((c) => c.code);
  assert.deepEqual(Object.keys(DETAILS).filter((c) => !codes.includes(c)), [], "details for no connector");
  for (const [code, f] of Object.entries(FACES)) {
    if (!f.pins) continue;
    const [x, y, w, h] = bounds(f);
    for (const [px, py] of f.pins) assert.ok(px >= x && px <= x + w && py >= y && py <= y + h, `${code}: a pin off the drawing`);
  }
  // the plugs that fit both German and French sockets
  for (const c of ["cee-7-7", "cee-7-17", "euro"]) assert.deepEqual(CONNECTOR_LIST.find((x) => x.code === c)?.fits, ["french-e", "schuko"], c);
});
