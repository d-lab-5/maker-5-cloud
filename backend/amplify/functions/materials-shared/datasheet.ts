// An article's datasheet (ADR-0026 in maker-5-shared): Turtle that agents
// read and people see as a table. Pure but for the SHACL check, which is the
// graphs' own (graph-shared/validate.ts), so a datasheet that the ontology's
// tests would refuse is refused here too.
//
// Whatever subject the Turtle gives its m5:Datasheet (a blank node, <>, a
// name of its own) becomes the article's datasheet IRI, and m5:datasheetOf
// points at the article: a datasheet pasted or proposed for one article
// cannot describe another, or anything else.

import N3 from "n3";
import { validateAbox } from "../graph-shared/validate";
import { ARTICLE, Refused } from "./stock";

export const MAX_SHEET_BYTES = 32_000;
const ID = "https://maker-5.cloud/id/";
const M5 = "https://maker-5.cloud/ontology#";
const SCHEMA = "https://schema.org/";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const { namedNode, quad: q } = N3.DataFactory;

export const articleIri = (id: string) => `${ID}article/${id}`;
export const sheetIri = (id: string) => `${articleIri(id)}/datasheet`;

/** UN/CEFACT unit codes the shapes allow, and how the site writes them. */
export const UNIT_LABEL: Record<string, string> = {
  VLT: "V", "2Z": "mV", AMP: "A", "4K": "mA", WTT: "W", KWT: "kW", MMT: "mm", CMT: "cm", MTR: "m", GRM: "g", KGM: "kg",
  HTZ: "Hz", KHZ: "kHz", MHZ: "MHz", A86: "GHz", OHM: "Ω", CEL: "°C", E09: "mAh", AMH: "Ah", "4L": "MB", E34: "GB", C62: "",
};

export interface SheetValue { name: string; value?: string; min?: string; max?: string; unit?: string; unitCode?: string }
export interface SheetPin { number?: number; name: string; role?: string }
export interface Sheet { url?: string; description?: string; values: SheetValue[]; interfaces: string[]; pins: SheetPin[] }

const parse = (ttl: string, base?: string) => new N3.Parser(base ? { baseIRI: base } : {}).parse(ttl);

/** A datasheet as the person wrote it, made the article's own and checked. */
export async function datasheetFields(ttl: unknown, articleId: string): Promise<{ ttl: string; sheet: Sheet }> {
  if (!ARTICLE.test(articleId)) throw new Refused("No such article.");
  const text = String(ttl ?? "");
  if (!text.trim()) throw new Refused("The datasheet is empty.");
  if (Buffer.byteLength(text, "utf8") > MAX_SHEET_BYTES) throw new Refused(`A datasheet is at most ${MAX_SHEET_BYTES / 1000} KB of Turtle.`);
  const canon = sheetIri(articleId);
  let quads: N3.Quad[];
  try { quads = parse(text, canon); } catch (e) { throw new Refused(`Not valid Turtle: ${(e as Error).message}`); }
  const sheets = [...new Set(quads.filter((x) => x.predicate.value === RDF_TYPE && x.object.value === M5 + "Datasheet").map((x) => x.subject))];
  if (sheets.length !== 1) throw new Refused("A datasheet has exactly one subject of type m5:Datasheet.");
  const was = sheets[0];
  const me = namedNode(canon);
  const swap = <T extends N3.Term>(t: T): T | N3.NamedNode => (t.equals(was) ? me : t);
  const out = quads
    .map((x) => q(swap(x.subject) as N3.Quad_Subject, x.predicate, swap(x.object) as N3.Quad_Object))
    .filter((x) => !(x.subject.equals(me) && x.predicate.value === M5 + "datasheetOf"));
  out.push(q(me, namedNode(M5 + "datasheetOf"), namedNode(articleIri(articleId))));
  const foreign = out.find((x) => x.subject.termType === "NamedNode" && x.subject.value !== canon && !x.subject.value.startsWith(`${canon}#`));
  if (foreign) throw new Refused(`A datasheet describes its article only; ${foreign.subject.value} is something else.`);
  const written = await new Promise<string>((resolve, reject) => {
    const w = new N3.Writer({ prefixes: { m5: M5, schema: SCHEMA, xsd: "http://www.w3.org/2001/XMLSchema#" } });
    w.addQuads(out);
    w.end((err, result) => (err ? reject(err) : resolve(result)));
  });
  const verdict = await validateAbox(written);
  if (!verdict.ok) throw new Refused(`The datasheet does not fit: ${verdict.problems.slice(0, 3).join("; ")}`);
  return { ttl: written, sheet: readSheet(written, articleId) };
}

/** The table people see: values with their units, interfaces, pins by number. */
export function readSheet(ttl: string, articleId: string): Sheet {
  const store = new N3.Store(parse(ttl));
  const me = namedNode(sheetIri(articleId));
  const one = (s: N3.Term, p: string) => store.getObjects(s as N3.Quad_Subject, namedNode(p), null)[0]?.value;
  const values = store.getObjects(me, namedNode(SCHEMA + "additionalProperty"), null).map((v) => {
    const unitCode = one(v, SCHEMA + "unitCode");
    return { name: one(v, SCHEMA + "name") ?? "", value: one(v, SCHEMA + "value"), min: one(v, SCHEMA + "minValue"),
      max: one(v, SCHEMA + "maxValue"), unitCode, unit: unitCode ? UNIT_LABEL[unitCode] ?? unitCode : undefined };
  });
  const pins = store.getObjects(me, namedNode(M5 + "hasPin"), null).map((p) => {
    const n = one(p, M5 + "pinNumber");
    const role = one(p, M5 + "pinRole");
    return { name: one(p, SCHEMA + "name") ?? "", number: n === undefined ? undefined : Number(n), role: role?.startsWith(M5 + "Pin") ? role.slice(M5.length + 3).toLowerCase() : undefined };
  }).sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9) || a.name.localeCompare(b.name));
  return {
    url: one(me, SCHEMA + "url"), description: one(me, SCHEMA + "description"),
    values, interfaces: store.getObjects(me, namedNode(M5 + "interface"), null).map((x) => x.value), pins,
  };
}
