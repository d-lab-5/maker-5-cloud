import * as React from "react";
import { CameraScanner } from "./Scanner";
import { TargetPicker } from "./TargetPicker";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";

/**
 * Put in (ADR-0027 in maker-5-shared): scan a thing, then where it goes, and
 * it is moved at once. A thing has one place: a unit goes into a box or into
 * another unit (the power supply into the PC), a box into a box (a box into
 * a drawer, a drawer into a cabinet), counted parts into a box. What sits
 * inside a thing goes with it. "Same place" keeps the target, so a box is
 * filled scan after scan.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Thing =
  | { kind: "unit"; tenantId: string; id: string; name: string; where: string; was: { boxId?: string; parentId?: string } }
  | { kind: "box"; tenantId: string; id: string; name: string; boxKind: string; where: string; was: { parentId?: string } }
  | { kind: "article"; tenantId: string; id: string; name: string; unit: string; loose: number; boxes: Array<{ boxId: string; qty: number; name?: string }> };
type Target = { kind: "unit" | "box"; tenantId: string; id: string; name: string; where: string };
type Done = { text: string; undo?: () => Promise<unknown> };

const inner = (path: m.PlaceStep[] | undefined) => (path ?? []).map((x) => x.name).join(" · ");

async function thingOf(raw: string, t: (k: string, v?: Record<string, string | number>) => string): Promise<Thing> {
  const r = await m.resolveCode(raw);
  if (r.status === "unit") {
    const d = await m.unit(r.tenantId, r.id);
    return { kind: "unit", tenantId: r.tenantId, id: r.id, name: d.unit.name || d.article?.name || d.unit.serial || r.id,
      where: inner(d.path) || (d.box?.name ?? ""), was: { boxId: d.unit.boxId, parentId: d.unit.parentId } };
  }
  if (r.status === "box") {
    const d = await m.box(r.tenantId, r.id);
    return { kind: "box", tenantId: r.tenantId, id: r.id, name: d.box.name, boxKind: d.box.kind,
      where: [...d.path].reverse().map((x) => x.name).join(" · "), was: { parentId: d.box.parentId } };
  }
  if (r.status === "article") {
    const d = await m.article(r.tenantId, r.id);
    if (d.article.tracking === "serial") throw new Error(t("ne.unitLabel", { name: d.article.name }));
    return { kind: "article", tenantId: r.tenantId, id: r.id, name: d.article.name, unit: d.article.unit,
      loose: Math.max(0, d.article.onHand - (d.article.boxed ?? 0)), boxes: d.boxes };
  }
  throw new Error(r.status === "blank" ? t("ne.blank") : t("ne.unknown"));
}

async function targetOf(raw: string, t: (k: string, v?: Record<string, string | number>) => string): Promise<Target> {
  const r = await m.resolveCode(raw);
  if (r.status === "box") {
    const d = await m.box(r.tenantId, r.id);
    return { kind: "box", tenantId: r.tenantId, id: r.id, name: d.box.name, where: [d.box.name, ...[...d.path].reverse().map((x) => x.name)].join(" · ") };
  }
  if (r.status === "unit") {
    const d = await m.unit(r.tenantId, r.id);
    const name = d.unit.name || d.article?.name || d.unit.serial || r.id;
    return { kind: "unit", tenantId: r.tenantId, id: r.id, name, where: [name, inner(d.path) || d.box?.name].filter(Boolean).join(" · ") };
  }
  throw new Error(t("ne.notPlace"));
}

export function Nest() {
  const { t } = useT();
  const [thing, setThing] = React.useState<Thing | null>(null);
  const [target, setTarget] = React.useState<Target | null>(null);
  const [keep, setKeep] = React.useState(false);
  const [count, setCount] = React.useState("1");
  const [from, setFrom] = React.useState<string>("");       // a box id, or "" for not in a box yet
  const [done, setDone] = React.useState<Done[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [typed, setTyped] = React.useState("");

  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };

  /** Move the thing into the target, and say where it is now. */
  const put = async (x: Thing, to: Target, qty?: number, fromBox?: string) => {
    if (x.tenantId !== to.tenantId) throw new Error(t("ne.otherOrg"));
    if (x.id === to.id) throw new Error(t("ne.itself"));
    let undo: Done["undo"];
    if (x.kind === "unit") {
      if (to.kind === "box") await m.checkIn(to.tenantId, to.id, { unitId: x.id });
      else await m.changeUnit(to.tenantId, x.id, { parentId: to.id });
      const was = x.was;
      undo = was.boxId ? () => m.checkIn(x.tenantId, was.boxId!, { unitId: x.id })
        : was.parentId ? () => m.changeUnit(x.tenantId, x.id, { parentId: was.parentId })
          : undefined;
    } else if (x.kind === "box") {
      if (to.kind !== "box") throw new Error(t("ne.boxInUnit"));
      await m.moveBox(to.tenantId, x.id, { parentId: to.id });
      const was = x.was.parentId;
      undo = () => m.moveBox(x.tenantId, x.id, { parentId: was ?? null });
    } else {
      if (to.kind !== "box") throw new Error(t("ne.partsInUnit"));
      const q = Number(qty) || 1;
      await m.moveStock(to.tenantId, x.id, { fromBoxId: fromBox || null, toBoxId: to.id, qty: q });
      undo = fromBox ? () => m.moveStock(x.tenantId, x.id, { fromBoxId: to.id, toBoxId: fromBox, qty: q }) : undefined;
    }
    const what = x.kind === "article" ? `${Number(qty) || 1} ${x.unit} ${x.name}` : x.name;
    setDone((d) => [{ text: `${what} → ${to.where}`, undo }, ...d].slice(0, 20));
  };

  const scannedThing = (raw: string) => run(async () => {
    const x = await thingOf(raw, t);
    if (x.kind === "article") {
      setCount("1"); setFrom(x.loose > 0 ? "" : x.boxes[0]?.boxId ?? "");
      setThing(x);
      return;
    }
    // with a kept place, a unit or a box goes straight in
    if (keep && target) { await put(x, target); setThing(null); return; }
    setThing(x);
  });
  const scannedTarget = (raw: string) => run(async () => {
    const to = await targetOf(raw, t);
    if (thing && thing.kind !== "article") { await put(thing, to); setThing(null); }
    setTarget(to);
  });
  const found = (raw: string) => (thing && thing.kind !== "article" ? scannedTarget(raw) : !thing ? scannedThing(raw) : scannedTarget(raw));
  const partsReady = thing?.kind === "article";
  // the camera starts again after each step and would read the same label twice: a repeat within 3 s is ignored
  const last = React.useRef({ raw: "", at: 0 });
  const fresh = (raw: string) => {
    const now = Date.now();
    if (raw === last.current.raw && now - last.current.at < 3000) return false;
    last.current = { raw, at: now };
    return true;
  };

  return (
    <div className="mk-card mk-intake">
      <p className="mk-panel__hint">{t("ne.hint")}</p>
      <label className="mk-muted"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> {t("ne.keep")}
        {keep && target && <> · <b>{target.name}</b></>}</label>

      {thing ? (
        <div className="mk-take">
          <p><span className="mk-muted">{t("ne.thing")}</span> <b>{thing.name}</b>
            {thing.kind !== "article" && thing.where && <span className="mk-muted"> · {t("ne.now", { where: thing.where })}</span>}{" "}
            <button type="button" className="mk-linkbutton" onClick={() => setThing(null)}>{t("mt.cancel")}</button></p>
          {partsReady && (
            <div className="mk-toolbar">
              <input className="mk-input mk-input--num" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("ne.qty")} />
              <span>{thing.unit}</span>
              <select className="mk-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("ne.from")}>
                {thing.loose > 0 && <option value="">{t("ne.loose", { n: thing.loose })}</option>}
                {thing.boxes.map((b) => <option key={b.boxId} value={b.boxId}>{t("ne.fromBox", { name: b.name ?? b.boxId, n: b.qty })}</option>)}
              </select>
              {keep && target && <button type="button" className="mk-button" disabled={busy} onClick={() => void run(async () => {
                await put(thing, target, Number(count), from); setThing(null);
              })}>{t("ne.putInto", { name: target.name })}</button>}
            </div>
          )}
          <p className="mk-panel__hint">{t("ne.hintTarget")}</p>
        </div>
      ) : <p className="mk-panel__hint">{t("ne.hintThing")}</p>}

      {thing ? (
        // where it goes: scanned, or picked from the list
        <TargetPicker key={thing.id} tenantId={thing.tenantId} kinds={thing.kind === "unit" ? ["box", "unit"] : ["box"]} skip={thing.id}
          onPick={async (x) => {
            const to: Target = { kind: x.kind, tenantId: thing.tenantId, id: x.id, name: x.name, where: x.name };
            await put(thing, to, Number(count), from); setTarget(to); setThing(null);
          }} />
      ) : <>
        <CameraScanner key="thing" auto onFound={(raw) => { if (fresh(raw)) void found(raw); }} />
        <form className="mk-form" onSubmit={(e) => {
          e.preventDefault(); const v = typed.trim(); if (!v) return; setTyped(""); void found(v);
        }}>
          <input className="mk-input" placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
            aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
          <button type="submit" className="mk-button mk-button--ghost" disabled={busy || !typed.trim()}>{t("sc.open")}</button>
        </form>
      </>}
      {error && <p className="mk-error" role="alert">{error}</p>}

      {done.length > 0 && (
        <div className="mk-intake__done">
          <h2 className="mk-panel__title">{t("ne.done", { n: done.length })}</h2>
          <ul className="mk-list">
            {done.map((x, i) => (
              <li key={i}><span>{x.text}</span>{x.undo && <>{" "}
                <button type="button" className="mk-linkbutton" onClick={() => void run(async () => {
                  await x.undo!(); setDone((d) => d.filter((_, j) => j !== i));
                })}>{t("ne.undo")}</button></>}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
