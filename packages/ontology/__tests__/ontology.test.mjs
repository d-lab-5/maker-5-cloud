// Same approach as digitalhome-cloud-darkfactory's core tests: n3 for parsing,
// @zazuko/env-node + rdf-validate-shacl for SHACL, as the Lambdas do.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import N3 from "n3";
import rdf from "@zazuko/env-node";
import SHACLValidator from "rdf-validate-shacl";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const parse = (ttl) => new N3.Parser().parse(ttl);

async function validate(abox) {
  const shapes = rdf.dataset(); shapes.addAll(parse(read("shapes/maker-5-shapes.ttl")));
  const data = rdf.dataset(); data.addAll(parse(abox)); data.addAll(parse(read("tbox/maker-5-concepts.ttl")));
  return new SHACLValidator(shapes, { factory: rdf }).validate(data);
}

const P = "@prefix m5: <https://maker-5.cloud/ontology#> . @prefix schema: <https://schema.org/> .\n";

test("the T-Box, the concepts and the shapes parse", () => {
  for (const f of ["tbox/maker-5.ttl", "tbox/maker-5-concepts.ttl", "tbox/maker-5-datasheets.ttl", "shapes/maker-5-shapes.ttl"]) assert.ok(parse(read(f)).length > 5, f);
});

test("every concept is labelled in EN, DE and FR", () => {
  const s = new N3.Store(parse(read("tbox/maker-5-concepts.ttl")));
  const SKOS = "http://www.w3.org/2004/02/skos/core#";
  for (const c of s.getSubjects("http://www.w3.org/1999/02/22-rdf-syntax-ns#type", SKOS + "Concept", null)) {
    const langs = s.getObjects(c, SKOS + "prefLabel", null).map((o) => o.language);
    for (const l of ["en", "de", "fr"]) assert.ok(langs.includes(l), `${c.value} has no @${l} prefLabel`);
  }
});

test("the example A-Box conforms", async () => {
  const r = await validate(read("abox/examples/example.ttl"));
  assert.ok(r.conforms, r.results.map((x) => x.message?.[0]?.value).join("; "));
});

test("a block without a name, or with a kind from no scheme, does not", async () => {
  assert.equal((await validate(`${P}<https://maker-5.cloud/id/block/b-1> a m5:Block .`)).conforms, false);
  assert.equal((await validate(`${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "x" ; m5:blockType m5:Nonsense .`)).conforms, false);
});

test("a block names one article of the stock, with a whole quantity", async () => {
  const A = "https://maker-5.cloud/id/article/a-abcdefghjk";
  const ok = `${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "Controller" ; m5:usesArticle <${A}> ; m5:quantity 2 .`;
  assert.ok((await validate(ok)).conforms);
  for (const bad of [`m5:usesArticle <https://example.org/a-1>`, `m5:usesArticle "a-abcdefghjk"`, `m5:usesArticle <${A}> ; m5:quantity 0`,
                     `m5:usesArticle <${A}> ; m5:quantity "two"`]) {
    assert.equal((await validate(`${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "x" ; ${bad} .`)).conforms, false, bad);
  }
});

test("a wire joins two pins of blocks, and a block's supply and place are one each (ADR-0014)", async () => {
  const B = "https://maker-5.cloud/id/block";
  const parts = `${P}<${B}/b-1> a m5:Block ; schema:name "Controller" ; m5:supplyState m5:SupplyToBuy ; m5:canvasX 40 ; m5:canvasY 80 .
<${B}/b-2> a m5:Block ; schema:name "Opto" .
<${B}/b-1#p11> a m5:Pin ; schema:name "GPIO17" ; m5:pinOf <${B}/b-1> ; m5:pinNumber 11 ; m5:pinRole m5:PinSignal .
<${B}/b-2#p4> a m5:Pin ; schema:name "C" ; m5:pinOf <${B}/b-2> ; m5:pinNumber 4 .`;
  const wire = `<https://maker-5.cloud/id/wire/w-1> a m5:Wire ; m5:wireColor "yellow" ;`;
  assert.ok((await validate(`${parts}\n${wire} m5:wireEnd <${B}/b-1#p11> , <${B}/b-2#p4> .`)).conforms);
  for (const bad of [`${wire} m5:wireEnd <${B}/b-1#p11> .`,
                     `<${B}/b-3> a m5:Block ; schema:name "x" ; m5:supplyState m5:PinPower .`,
                     `<${B}/b-1#p12> a m5:Pin ; schema:name "y" .`,
                     `<${B}/b-1#p13> a m5:Pin ; schema:name "z" ; m5:pinOf <${B}/b-1> ; m5:pinRole m5:SupplyToBuy .`]) {
    assert.equal((await validate(`${parts}\n${bad}`)).conforms, false, bad);
  }
});

test("a block names at most one Fritzing part, by its file in the library", async () => {
  const B = `${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "Opto" ;`;
  assert.ok((await validate(`${B} m5:fritzingPart "core/Sharp-PC817.fzp" .`)).conforms);
  for (const bad of [`"https://example.org/x.fzp"`, `"obsolete/x.fzp"`, `"core/../x.fzp"`, `"core/a.fzp", "core/b.fzp"`]) {
    assert.equal((await validate(`${B} m5:fritzingPart ${bad} .`)).conforms, false, bad);
  }
});

test("ADR-0020: a block records the commit last deployed to it, and when", async () => {
  const B = `${P}@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .\n<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "Pi" ;`;
  const at = `"2026-11-20T12:00:00Z"^^xsd:dateTime`;
  assert.ok((await validate(`${B} m5:deployedCommit "${"a".repeat(40)}" ; m5:deployedAt ${at} .`)).conforms);
  assert.equal((await validate(`${B} m5:deployedCommit "abc" .`)).conforms, false);
  assert.equal((await validate(`${B} m5:deployedAt "yesterday" .`)).conforms, false);
});

test("ADR-0021: a block's picture is a Wokwi element, drawn, or the agent's SVG", async () => {
  const B = `${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "Relay" ;`;
  for (const ok of [`m5:partImage "wokwi:arduino-uno"`, `m5:partImage "drawn"`, `m5:partDrawing "<svg viewBox='0 0 10 10'></svg>"`]) {
    assert.ok((await validate(`${B} ${ok} .`)).conforms, ok);
  }
  for (const bad of [`m5:partImage "https://example.org/x.svg"`, `m5:partImage "wokwi:Bad Name"`, `m5:partDrawing "<script/>"`,
    `m5:partDrawing "<svg>${"x".repeat(40001)}</svg>"`]) {
    assert.equal((await validate(`${B} ${bad} .`)).conforms, false, bad.slice(0, 40));
  }
});

test("A pin is drawn left, right or at the bottom", async () => {
  const B = `${P}<https://maker-5.cloud/id/block/b-1> a m5:Block ; schema:name "Relay" .
    <https://maker-5.cloud/id/pin/b-1.1> a m5:Pin ; schema:name "IN" ; m5:pinOf <https://maker-5.cloud/id/block/b-1> ;`;
  for (const ok of ["left", "right", "bottom"]) assert.ok((await validate(`${B} m5:pinSide "${ok}" .`)).conforms, ok);
  assert.equal((await validate(`${B} m5:pinSide "top" .`)).conforms, false);
  assert.ok((await validate(`${B} m5:pinSide "left" ; m5:pinPlace 3 .`)).conforms);
  assert.equal((await validate(`${B} m5:pinPlace 0 .`)).conforms, false);
});

test("a thing has one place: stored in a box, or installed in a unit, not both", async () => {
  const places = P + `@prefix ex: <https://example.org/#> .
    ex:cab a m5:Box ; m5:boxKind m5:BoxKindCabinet .
    ex:box3 a m5:Box ; m5:boxKind m5:BoxKindBox ; m5:storedIn ex:cab .
    ex:pc a m5:Unit ; m5:storedIn ex:box3 .
    ex:psu a m5:Unit ; m5:installedIn ex:pc .`;
  const ok = await validate(places);
  assert.ok(ok.conforms, ok.results.map((x) => x.message?.[0]?.value).join("; "));
  const both = await validate(places + "\nex:psu m5:storedIn ex:cab .");
  assert.equal(both.conforms, false);
  const twice = await validate(places + "\nex:pc m5:storedIn ex:cab .");
  assert.equal(twice.conforms, false);
});

test("an article's datasheet: values with units, interfaces, pins; a unit it does not know is refused", async () => {
  const ds = P + `@prefix ex: <https://example.org/#> .
    ex:adapter a m5:Article .
    ex:ds a m5:Datasheet ; m5:datasheetOf ex:adapter ; schema:url <https://example.org/adapter.pdf> ;
      schema:additionalProperty [ a schema:PropertyValue ; schema:name "Output voltage" ; schema:value 20 ; schema:unitCode "VLT" ] ,
                                [ a schema:PropertyValue ; schema:name "Input" ; schema:minValue 100 ; schema:maxValue 240 ; schema:unitCode "VLT" ] ;
      m5:interface "DC barrel 5.5 × 2.5 mm" ;
      m5:hasPin [ a m5:PinSpec ; schema:name "VCC" ; m5:pinNumber 1 ; m5:pinRole m5:PinPower ] .`;
  const ok = await validate(ds);
  assert.ok(ok.conforms, ok.results.map((x) => x.message?.[0]?.value).join("; "));
  const bad = await validate(ds.replace('"VLT" ] ,', '"VOLTS" ] ,'));
  assert.equal(bad.conforms, false);
  const orphan = await validate(P + `<https://example.org/#d> a m5:Datasheet .`);
  assert.equal(orphan.conforms, false);
});

test("connectors: an article's plugs and sockets come from m5:Connectors (ADR-0029)", async () => {
  const ok = await validate(P + `@prefix ex: <https://example.org/#> .
    ex:cable a m5:Article ; m5:hasPlug m5:Connector-usb-c , m5:Connector-usb-a .`);
  assert.ok(ok.conforms, ok.results.map((x) => x.message?.[0]?.value).join("; "));
  const bad = await validate(P + `@prefix ex: <https://example.org/#> .
    ex:cable a m5:Article ; m5:hasSocket m5:PinPower .`);
  assert.equal(bad.conforms, false);
});

// ADR-0031: datasheet templates
test("templates ask for real characteristics, for real categories; each characteristic is whole", () => {
  const SKOS = "http://www.w3.org/2004/02/skos/core#", M5 = "https://maker-5.cloud/ontology#", RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
  const s = new N3.Store([...parse(read("tbox/maker-5-datasheets.ttl")), ...parse(read("tbox/maker-5-concepts.ttl"))]);
  const one = (x, p) => s.getObjects(x, p, null)[0];
  const chars = s.getSubjects(RDF + "type", M5 + "Characteristic", null);
  assert.ok(chars.length > 40);
  const shapeUnits = /schema:unitCode ; sh:maxCount 1 ; sh:in \(([^)]*)\)/.exec(read("shapes/maker-5-shapes.ttl"))[1].match(/"([^"]+)"/g).map((u) => u.slice(1, -1));
  for (const c of chars) {
    const kind = one(c, M5 + "valueKind")?.value;
    assert.ok(["number", "range", "text", "choice", "yesno"].includes(kind), `${c.value}: kind ${kind}`);
    for (const l of ["en", "de", "fr"]) assert.ok(s.getObjects(c, SKOS + "prefLabel", null).some((o) => o.language === l), `${c.value} @${l}`);
    const unit = one(c, M5 + "unitCode")?.value;
    if (unit) assert.ok(shapeUnits.includes(unit), `${c.value}: unit ${unit} is not in the value shape`);
    if (kind === "choice") {
      const from = one(c, M5 + "choicesFrom");
      // a collection's members, a scheme's concepts, or a group's narrower concepts (as the lamp bases)
      const n = s.getObjects(from, SKOS + "member", null).length + s.getSubjects(SKOS + "inScheme", from, null).length
        + s.getSubjects(SKOS + "broader", from, null).length;
      assert.ok(n > 1, `${c.value}: no choices`);
    }
  }
  let general = 0;
  for (const t of s.getSubjects(RDF + "type", M5 + "SheetTemplate", null)) {
    const cat = one(t, M5 + "forCategory");
    if (!cat) general++;
    else assert.ok(one(cat, SKOS + "notation"), `${t.value}: ${cat.value} is no category`);
    const asks = [];
    for (let n = one(t, M5 + "asks"); n && n.value !== RDF + "nil"; n = one(n, RDF + "rest")) asks.push(one(n, RDF + "first"));
    assert.ok(asks.length > 0, t.value);
    for (const a of asks) assert.ok(chars.some((c) => c.equals(a)), `${t.value} asks ${a.value}, no characteristic`);
  }
  assert.equal(general, 1, "one template for every article");
});

test("every Brick match is a Brick EntityProperty", { skip: !fs.existsSync(process.env.BRICK_TTL ?? "") && "set BRICK_TTL to Brick+extensions.ttl to check" }, () => {
  const brick = read(path.relative(root, process.env.BRICK_TTL));
  const s = new N3.Store(parse(read("tbox/maker-5-datasheets.ttl")));
  const SKOS = "http://www.w3.org/2004/02/skos/core#";
  for (const p of ["exactMatch", "closeMatch"]) for (const q of s.getQuads(null, SKOS + p, null, null)) {
    const name = q.object.value.split("#")[1];
    assert.match(brick, new RegExp(`^brick:${name} a owl:ObjectProperty,\\s+brick:EntityProperty`, "m"), `${q.subject.value} → brick:${name}`);
  }
});
