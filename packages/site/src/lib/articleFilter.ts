import { CONNECTOR_LIST, categoryName } from "@dlab5/maker-5-core";

export interface PickedConnector { c: string; side?: "plug" | "socket"; n?: number }

/** An article's connectors as words: their names in every language and the words people use (ADR-0029). */
export const connectorText = (list?: PickedConnector[]) => (list ?? []).map((x) => {
  const k = CONNECTOR_LIST.find((c) => c.code === x.c);
  return k ? `${k.code} ${Object.values(k.label).join(" ")} ${k.words ?? ""}` : x.c;
}).join(" ");

/** It has the connector, or one of the group's ("usb"); an empty code is any. */
export function hasConnector(list: PickedConnector[] | undefined, code: string): boolean {
  if (!code) return true;
  return (list ?? []).some((x) => x.c === code || CONNECTOR_LIST.find((c) => c.code === x.c)?.group === code);
}

/**
 * Whether an article matches what is typed in a filter, as it is typed: every
 * word must appear somewhere in its name, maker, part number, place, shop
 * numbers or category ("ada" finds both AC adapters). Done here, in the
 * browser, on the list already loaded, so the list changes with each key.
 */
export function matchesQuery(a: { name: string; category: string; manufacturer?: string; mpn?: string; location?: string; note?: string; supplierRefs?: string[]; connectors?: PickedConnector[] }, q: string, lang = "en"): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [a.name, a.manufacturer, a.mpn, a.location, ...(a.supplierRefs ?? []), categoryName(a.category, lang, true), a.note, connectorText(a.connectors)]
    .filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}
