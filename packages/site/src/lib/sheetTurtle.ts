/**
 * A datasheet's Turtle from the form (ADR-0031 in maker-5-shared): its
 * template's values, each with its characteristic as schema:propertyID and
 * its unit, then the other values, interfaces, pins, link and description as
 * they were. The server checks it as it checks Turtle typed by hand.
 */
import type { Characteristic } from "@dlab5/maker-5-core";

export interface FormValue { value?: string; min?: string; max?: string }
export interface OtherValue { name: string; value?: string; min?: string; max?: string; unitCode?: string }
export interface SheetRest {
  url?: string; description?: string; interfaces: string[];
  pins: Array<{ number?: number; name: string; role?: string }>;
}

const str = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
/** A number as a number, anything else as text: "20" → 20, "4,5" → 4.5, "DDR4" → "DDR4". */
export function literal(v: string): string {
  const t = v.trim().replace(/^(-?\d+),(\d+)$/, "$1.$2");
  return /^-?\d+(\.\d+)?$/.test(t) ? t : str(v.trim());
}
const ROLE: Record<string, string> = { power: "PinPower", ground: "PinGround", signal: "PinSignal", audio: "PinAudio", video: "PinVideo", data: "PinData" };

function valueOf(name: string, v: FormValue, unitCode?: string, propertyID?: string, bool = false): string | null {
  const has = (x?: string) => x !== undefined && x.trim() !== "";
  if (!has(v.value) && !has(v.min) && !has(v.max)) return null;
  const parts = [`a schema:PropertyValue`, `schema:name ${str(name)}`];
  if (propertyID) parts.push(`schema:propertyID <${propertyID}>`);
  if (has(v.value)) parts.push(`schema:value ${bool ? (v.value === "true" ? "true" : "false") : literal(v.value!)}`);
  else {
    if (has(v.min)) parts.push(`schema:minValue ${literal(v.min!)}`);
    if (has(v.max)) parts.push(`schema:maxValue ${literal(v.max!)}`);
  }
  if (unitCode) parts.push(`schema:unitCode ${str(unitCode)}`);
  return `[ ${parts.join(" ; ")} ]`;
}

export function sheetTurtle(fields: Characteristic[], form: Record<string, FormValue>, others: OtherValue[], rest: SheetRest): string {
  const values = [
    ...fields.map((c) => valueOf(c.label.en ?? c.code, form[c.code] ?? {}, c.unitCode, c.iri, c.kind === "yesno")),
    ...others.filter((o) => o.name.trim()).map((o) => valueOf(o.name.trim(), o, o.unitCode || undefined)),
  ].filter((x): x is string => Boolean(x));
  const lines = ["@prefix m5: <https://maker-5.cloud/ontology#> .", "@prefix schema: <https://schema.org/> .", "", "[] a m5:Datasheet"];
  if (rest.url) lines.push(`  ; schema:url <${rest.url}>`);
  if (rest.description) lines.push(`  ; schema:description ${str(rest.description)}`);
  if (values.length) lines.push(`  ; schema:additionalProperty\n    ${values.join(" ,\n    ")}`);
  for (const i of rest.interfaces) lines.push(`  ; m5:interface ${str(i)}`);
  const pins = rest.pins.map((p) => `[ a m5:PinSpec ; schema:name ${str(p.name)}${p.number !== undefined ? ` ; m5:pinNumber ${p.number}` : ""}${p.role && ROLE[p.role] ? ` ; m5:pinRole m5:${ROLE[p.role]}` : ""} ]`);
  if (pins.length) lines.push(`  ; m5:hasPin\n    ${pins.join(" ,\n    ")}`);
  return lines.join("\n") + " .\n";
}

/** The form's values from a datasheet: by characteristic, else by the same name in any language. */
export function formFrom(fields: Characteristic[], values: Array<OtherValue & { propertyID?: string }>) {
  const form: Record<string, FormValue> = {};
  const used = new Set<number>();
  for (const c of fields) {
    const names = Object.values(c.label).map((l) => l.toLowerCase());
    const i = values.findIndex((v, k) => !used.has(k) && (v.propertyID === c.iri || (!v.propertyID && names.includes(v.name.toLowerCase()))));
    if (i < 0) continue;
    used.add(i);
    const v = values[i];
    form[c.code] = { value: v.value, min: v.min, max: v.max };
  }
  const others = values.filter((_, k) => !used.has(k)).map(({ name, value, min, max, unitCode }) => ({ name, value, min, max, unitCode }));
  return { form, others };
}
