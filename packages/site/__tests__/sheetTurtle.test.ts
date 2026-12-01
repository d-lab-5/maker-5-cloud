import { test } from "node:test";
import assert from "node:assert/strict";
import N3 from "n3";
import { CHARACTERISTICS, SHEET_TEMPLATES } from "../../core/src/sheetTemplates.generated.ts";
import { formFrom, literal, sheetTurtle } from "../src/lib/sheetTurtle.ts";

// ADR-0031: the form writes Turtle the server's check reads back
const templateFor = (category: string) => {
  const asks = (cat: string) => SHEET_TEMPLATES.find((t) => t.category === cat)?.asks ?? [];
  const codes = [...new Set([...asks(""), ...asks(category.split("/")[0]), ...asks(category)])];
  return codes.map((c) => CHARACTERISTICS.find((x) => x.code === c)!);
};
const S = "https://schema.org/";

test("numbers stay numbers, text is quoted", () => {
  assert.equal(literal("20"), "20");
  assert.equal(literal("4,5"), "4.5");
  assert.equal(literal("DDR4 \"fast\""), '"DDR4 \\"fast\\""');
});

test("a battery's form becomes values with their characteristic and unit; the rest stays", () => {
  const fields = templateFor("power/batteries");
  const ttl = sheetTurtle(fields, {
    "cell-size": { value: "aa" }, chemistry: { value: "nimh" }, "nominal-voltage": { value: "1,2" }, capacity: { value: "2000" },
    rechargeable: { value: "true" }, "operating-temperature": { min: "-20", max: "50" },
  }, [{ name: "Self-discharge", value: "15 % a year" }], { url: "https://example.org/aa.pdf", interfaces: [], pins: [{ number: 1, name: "+", role: "power" }] });
  const store = new N3.Store(new N3.Parser().parse(ttl));
  const vals = store.getObjects(null, N3.DataFactory.namedNode(S + "additionalProperty"), null);
  assert.equal(vals.length, 7);
  const byId = (code: string) => vals.find((v) => store.getObjects(v, N3.DataFactory.namedNode(S + "propertyID"), null)[0]?.value.endsWith(`#Char-${code}`));
  const one = (v: N3.Term | undefined, p: string) => store.getObjects(v as N3.Quad_Subject, N3.DataFactory.namedNode(S + p), null)[0]?.value;
  assert.equal(one(byId("capacity"), "unitCode"), "E09");
  assert.equal(one(byId("nominal-voltage"), "value"), "1.2");
  assert.equal(one(byId("operating-temperature"), "minValue"), "-20");
  assert.equal(one(byId("cell-size"), "value"), "aa");
  // read back into the form: by characteristic, the other value stays other
  const values = vals.map((v) => ({ name: one(v, "name")!, value: one(v, "value"), min: one(v, "minValue"), max: one(v, "maxValue"),
    unitCode: one(v, "unitCode"), propertyID: one(v, "propertyID") }));
  const back = formFrom(fields, values);
  assert.equal(back.form.capacity.value, "2000");
  assert.deepEqual(back.others.map((o) => o.name), ["Self-discharge"]);
});

test("an old value without a characteristic is matched by its name, in any language", () => {
  const { form, others } = formFrom(templateFor("power/supplies"), [{ name: "Ausgangsspannung", value: "12", unitCode: "VLT" }, { name: "Colour", value: "black" }]);
  assert.equal(form["output-voltage"].value, "12");
  assert.deepEqual(others.map((o) => o.name), ["Colour"]);
});
