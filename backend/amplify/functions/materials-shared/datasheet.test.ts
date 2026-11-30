import { test } from "node:test";
import assert from "node:assert/strict";
import { Refused } from "./stock";
import { datasheetFields, sheetIri, articleIri } from "./datasheet";

// ADR-0026. The adapter and its numbers are invented.
const A = "a-23456789ab";
const P = "@prefix m5: <https://maker-5.cloud/ontology#> . @prefix schema: <https://schema.org/> .\n";
const SHEET = P + `[] a m5:Datasheet ; schema:url <https://example.org/adapter.pdf> ;
  schema:additionalProperty [ a schema:PropertyValue ; schema:name "Output voltage" ; schema:value 20 ; schema:unitCode "VLT" ] ,
                            [ a schema:PropertyValue ; schema:name "Output current" ; schema:value 4.5 ; schema:unitCode "AMP" ] ;
  m5:interface "DC barrel 5.5 × 2.5 mm" ;
  m5:hasPin [ a m5:PinSpec ; schema:name "GND" ; m5:pinNumber 2 ; m5:pinRole m5:PinGround ] ,
            [ a m5:PinSpec ; schema:name "VCC" ; m5:pinNumber 1 ; m5:pinRole m5:PinPower ] .`;

test("a datasheet becomes the article's own, and reads as a table", async () => {
  const got = await datasheetFields(SHEET, A);
  assert.ok(got.ttl.includes(`<${sheetIri(A)}>`));
  assert.ok(got.ttl.includes(`m5:datasheetOf <${articleIri(A)}>`));
  assert.deepEqual(got.sheet.values.map((v) => `${v.name} ${v.value} ${v.unit}`).sort(), ["Output current 4.5 A", "Output voltage 20 V"]);
  assert.deepEqual(got.sheet.pins.map((p) => `${p.number} ${p.name} ${p.role}`), ["1 VCC power", "2 GND ground"]);
  assert.deepEqual(got.sheet.interfaces, ["DC barrel 5.5 × 2.5 mm"]);
  assert.equal(got.sheet.url, "https://example.org/adapter.pdf");
});

test("a datasheet naming another article is made this one's", async () => {
  const other = SHEET.replace("[] a m5:Datasheet ;", "<https://example.org/x> a m5:Datasheet ; m5:datasheetOf <https://example.org/other> ;");
  const got = await datasheetFields(other, A);
  assert.ok(got.ttl.includes(`m5:datasheetOf <${articleIri(A)}>`));
  assert.ok(!got.ttl.includes("example.org/other"));
});

test("what does not fit is refused", async () => {
  await assert.rejects(datasheetFields(SHEET.replace('"VLT"', '"VOLTS"'), A), Refused);
  await assert.rejects(datasheetFields("not turtle", A), /Not valid Turtle/);
  await assert.rejects(datasheetFields(P + "<https://example.org/b> a m5:Block .", A), /exactly one/);
  await assert.rejects(datasheetFields(SHEET + `\n<https://example.org/evil> schema:name "x" .`, A), /something else/);
  await assert.rejects(datasheetFields("", A), /empty/);
  await assert.rejects(datasheetFields(SHEET, "nope"), Refused);
});
