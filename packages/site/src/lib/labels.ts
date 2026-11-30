import * as m from "./materials";
import type { LabelItem } from "../components/Labels";

/** What a label is printed for: a unit, or an article counted in bulk. */
export interface LabelTarget { kind: "unit" | "article"; id: string; title: string; sub?: string }

/**
 * The labels for units or articles, with our own code on each: the code it
 * has, or a fresh one minted and bound to it here. The article's details and
 * the order line's check-in both print through it.
 */
export async function labelItems(tenantId: string, targets: LabelTarget[]): Promise<LabelItem[]> {
  const items: LabelItem[] = [];
  const need: LabelTarget[] = [];
  for (const x of targets) {
    const codes = x.kind === "unit" ? (await m.unit(tenantId, x.id)).codes : (await m.article(tenantId, x.id)).codes;
    const have = codes.find((c) => c.kind === "m5")?.value;
    if (have) items.push({ code: have, title: x.title, sub: x.sub }); else need.push(x);
  }
  if (need.length) {
    const fresh = await m.mintCodes(tenantId, need.length);
    for (let i = 0; i < need.length && i < fresh.length; i++) {
      await m.bindCode(tenantId, fresh[i].code, need[i].kind, need[i].id);
      items.push({ code: fresh[i].code, title: need[i].title, sub: need[i].sub });
    }
  }
  return items;
}
