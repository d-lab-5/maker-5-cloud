/**
 * Datasheet templates (ADR-0031 in maker-5-shared), from the ontology's
 * m5:SheetTemplate (sheetTemplates.generated.ts, written by
 * backend/scripts/sync-ontology.mjs). An article's form is every article's
 * characteristics, then its top category's, then its own, each once; the
 * same merge as @dlab5/inventory's templateFor, which the backend uses.
 */
import { CHARACTERISTICS, SHEET_TEMPLATES, type Characteristic, type SheetTemplate } from "./sheetTemplates.generated.js";

export { CHARACTERISTICS, SHEET_TEMPLATES };
export type { Characteristic, SheetTemplate };

export function templateFor(category: string): Characteristic[] {
  const top = category.split("/")[0];
  const asks = (cat: string) => SHEET_TEMPLATES.find((t) => t.category === cat)?.asks ?? [];
  const codes = [...new Set([...asks(""), ...(top !== category ? asks(top) : []), ...asks(category)])];
  return codes.map((c) => CHARACTERISTICS.find((x) => x.code === c)).filter((c): c is Characteristic => Boolean(c));
}

export const characteristicByIri = (iri: string): Characteristic | undefined => CHARACTERISTICS.find((c) => c.iri === iri);
