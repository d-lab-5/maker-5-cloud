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
    assert.ok(w > 1 && w < 70 && h > 1 && h < 70, `${code}: ${w} × ${h} mm`);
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
