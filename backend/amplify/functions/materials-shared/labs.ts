// The kind of lab an organisation is (ADR-0034 in maker-5-shared): an
// electronics lab and a general lab offer different article categories, so
// their stocks don't mix. Tools, fasteners, consumables and "other" are in
// both. An organisation without a lab is an electronics lab.

import { CATEGORY_LIST } from "./categories.generated";
import { getTenant } from "../shared/spaces";

export type Lab = "electronics" | "general";
export const labOf = (v: unknown): Lab => (v === "general" ? "general" : "electronics");

const LAB_NAME: Record<Lab, string> = { electronics: "an electronics lab", general: "a general lab" };

/** The categories among these that the lab does not offer (unknown ones are left to the store). */
export function outsideLab(lab: Lab, categories: unknown[]): string[] {
  return [...new Set(categories.map((c) => String(c ?? "")).filter(Boolean))].filter((code) => {
    const c = CATEGORY_LIST.find((x) => x.code === code);
    return c && !(c.labs ?? []).includes(lab);
  });
}

/** Refuses an article in a category its organisation's lab does not offer. */
export async function checkLab(tenantId: string, categories: unknown[], lookup = getTenant): Promise<void> {
  if (!categories.some((c) => c)) return;
  const lab = labOf((await lookup(tenantId))?.lab);
  const bad = outsideLab(lab, categories);
  if (bad.length) throw new Error(`This organisation is ${LAB_NAME[lab]}: ${bad.join(", ")} belongs to the other kind of lab. Pick one of its categories (catalogue lists them).`);
}

/** Each organisation's lab, for the workspace list. */
export async function labsOf(ids: string[], lookup = getTenant): Promise<Record<string, Lab>> {
  const out: Record<string, Lab> = {};
  await Promise.all(ids.map(async (id) => { out[id] = labOf((await lookup(id).catch(() => null))?.lab); }));
  return out;
}
