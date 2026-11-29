import { categoryName } from "@dlab5/maker-5-core";

/**
 * Whether an article matches what is typed in a filter, as it is typed: every
 * word must appear somewhere in its name, maker, part number, place, shop
 * numbers or category ("ada" finds both AC adapters). Done here, in the
 * browser, on the list already loaded, so the list changes with each key.
 */
export function matchesQuery(a: { name: string; category: string; manufacturer?: string; mpn?: string; location?: string; note?: string; supplierRefs?: string[] }, q: string, lang = "en"): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [a.name, a.manufacturer, a.mpn, a.location, ...(a.supplierRefs ?? []), categoryName(a.category, lang, true), a.note]
    .filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}
