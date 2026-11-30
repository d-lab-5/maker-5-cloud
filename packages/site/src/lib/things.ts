import * as m from "./materials";

/**
 * What Put in and Take out handle (ADR-0027 in maker-5-shared): a unit, a box,
 * or counted parts (an article's label), read from a scan or a pick, with
 * where it was, so each step can be undone.
 */

type T = (k: string, v?: Record<string, string | number>) => string;

export type Thing =
  | { kind: "unit"; tenantId: string; id: string; name: string; where: string; was: { boxId?: string; parentId?: string } }
  | { kind: "box"; tenantId: string; id: string; name: string; where: string; was: { parentId?: string } }
  | { kind: "article"; tenantId: string; id: string; name: string; unit: string; loose: number; boxes: Array<{ boxId: string; qty: number; name?: string }> };

export type Done = { text: string; undo?: () => Promise<unknown> };

const inner = (path: m.PlaceStep[] | undefined) => (path ?? []).map((x) => x.name).join(" · ");

/** A unit or a box by its id: what it is called and where it sits now. */
export async function thingById(tenantId: string, kind: "unit" | "box", id: string): Promise<Thing> {
  if (kind === "unit") {
    const d = await m.unit(tenantId, id);
    return { kind: "unit", tenantId, id, name: d.unit.name || d.article?.name || d.unit.serial || id,
      where: inner(d.path) || (d.box?.name ?? ""), was: { boxId: d.unit.boxId, parentId: d.unit.parentId } };
  }
  const d = await m.box(tenantId, id);
  return { kind: "box", tenantId, id, name: d.box.name,
    where: [...d.path].reverse().map((x) => x.name).join(" · "), was: { parentId: d.box.parentId } };
}

/** What a scanned label is; a unit's article label is refused (which unit?). */
export async function thingOf(raw: string, t: T): Promise<Thing> {
  const r = await m.resolveCode(raw);
  if (r.status === "foreign") throw new Error(t("sc.foreign", { system: m.SYSTEM_NAMES[r.system] ?? r.system }));
  if (r.status === "unit" || r.status === "box") return thingById(r.tenantId, r.status, r.id);
  if (r.status === "article") {
    const d = await m.article(r.tenantId, r.id);
    if (d.article.tracking === "serial") throw new Error(t("ne.unitLabel", { name: d.article.name }));
    return { kind: "article", tenantId: r.tenantId, id: r.id, name: d.article.name, unit: d.article.unit,
      loose: Math.max(0, d.article.onHand - (d.article.boxed ?? 0)), boxes: d.boxes };
  }
  throw new Error(r.status === "blank" ? t("ne.blank") : t("ne.unknown"));
}

/**
 * Take a thing out of what it is in: a unit out of its device, or out of its
 * box (then it is with the person); a box out of its drawer or cabinet;
 * counted parts out of a box. Returns the line for the list, with its undo.
 */
export async function takeOut(x: Thing, t: T, qty = 1, fromBox = ""): Promise<Done> {
  if (x.kind === "unit") {
    const { parentId, boxId } = x.was;
    if (parentId) {
      await m.changeUnit(x.tenantId, x.id, { parentId: null });
      return { text: `${x.name} ← ${x.where}`, undo: () => m.changeUnit(x.tenantId, x.id, { parentId }) };
    }
    if (boxId) {
      await m.checkOut(x.tenantId, boxId, { unitId: x.id });
      return { text: `${x.name} ← ${x.where}`, undo: () => m.checkIn(x.tenantId, boxId, { unitId: x.id }) };
    }
    throw new Error(t("out.nowhere", { name: x.name }));
  }
  if (x.kind === "box") {
    const was = x.was.parentId;
    if (!was) throw new Error(t("out.nowhere", { name: x.name }));
    await m.moveBox(x.tenantId, x.id, { parentId: null });
    return { text: `${x.name} ← ${x.where}`, undo: () => m.moveBox(x.tenantId, x.id, { parentId: was }) };
  }
  const box = x.boxes.find((b) => b.boxId === fromBox);
  if (!box) throw new Error(t("out.noBox", { name: x.name }));
  const q = Math.max(1, Number(qty) || 1);
  await m.checkOut(x.tenantId, box.boxId, { articleId: x.id, qty: q });
  return { text: `${q} ${x.unit} ${x.name} ← ${box.name ?? box.boxId}`, undo: () => m.checkIn(x.tenantId, box.boxId, { articleId: x.id, qty: q }) };
}
