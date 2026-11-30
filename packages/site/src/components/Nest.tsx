import * as React from "react";
import { CameraScanner } from "./Scanner";
import { TargetPicker, useOrg, type Target } from "./TargetPicker";
import * as m from "../lib/materials";
import { thingById, thingOf, type Done, type Thing } from "../lib/things";
import { useT } from "../lib/i18n";

/**
 * Put in (ADR-0027 in maker-5-shared): first the place, then what goes in,
 * one thing after another, until Stop. The place is a box, shelf, drawer or
 * cabinet, or a device (a power supply into its PC). Each thing is moved as
 * soon as it is scanned or picked; counted parts ask how many first. What sits
 * inside a thing goes with it. Each line can be undone.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Place = { kind: "box" | "unit"; tenantId: string; id: string; name: string };
type Parts = Extract<Thing, { kind: "article" }>;

export function Nest() {
  const { t } = useT();
  const [org, orgChoice] = useOrg();
  const [place, setPlace] = React.useState<Place | null>(null);
  const [parts, setParts] = React.useState<Parts | null>(null);
  const [count, setCount] = React.useState("1");
  const [from, setFrom] = React.useState("");       // a box id, or "" for not in a box yet
  const [done, setDone] = React.useState<Done[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [typed, setTyped] = React.useState("");
  // the camera stops at each label; a new round starts it again for the next thing
  const [round, setRound] = React.useState(0);
  const last = React.useRef({ raw: "", at: 0 });

  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };

  /** Move the thing into the place, and list it. */
  const put = async (x: Thing, to: Place, qty?: number, fromBox?: string) => {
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
    setDone((d) => [{ text: `${what} → ${to.name}`, undo }, ...d].slice(0, 30));
  };

  /** A thing scanned or picked: in at once; counted parts ask how many. */
  const take = async (x: Thing, to: Place) => {
    if (x.id === to.id) return;   // the place's own label, read again
    if (x.kind === "article") {
      if (to.kind !== "box") throw new Error(t("ne.partsInUnit"));
      setCount("1"); setFrom(x.loose > 0 ? "" : x.boxes.find((b) => b.boxId !== to.id)?.boxId ?? "");
      setParts(x);
      return;
    }
    await put(x, to);
  };

  const scanned = (raw: string) => {
    const now = Date.now();
    const again = raw === last.current.raw && now - last.current.at < 3000;
    last.current = { raw, at: now };
    if (again || !place) { setRound((r) => r + 1); return; }
    const to = place;
    void run(async () => { try { await take(await thingOf(raw, t), to); } finally { setRound((r) => r + 1); } });
  };

  const stop = () => { setPlace(null); setParts(null); setError(""); };

  return (
    <div className="mk-card mk-intake">
      {!place ? (<>
        <p className="mk-panel__hint">{t("ne.hintPlace")}</p>
        {orgChoice}
        {org && <TargetPicker key={org} tenantId={org} kinds={["box", "unit"]} anyTenant
          onPick={(x: Target) => { setError(""); setPlace({ kind: x.kind, tenantId: x.tenantId ?? org, id: x.id, name: x.name }); }} />}
      </>) : (<>
        <div className="mk-intake__place">
          <span className="mk-muted">{t("ne.into")}</span> <b>{place.name}</b>{" "}
          <button type="button" className="mk-button" onClick={stop}>{t("ne.stop")}</button>
        </div>
        {parts ? (
          <div className="mk-take">
            <p><span className="mk-muted">{t("ne.thing")}</span> <b>{parts.name}</b></p>
            <div className="mk-toolbar">
              <input className="mk-input mk-input--num" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("ne.qty")} />
              <span>{parts.unit}</span>
              <select className="mk-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("ne.from")}>
                {parts.loose > 0 && <option value="">{t("ne.loose", { n: parts.loose })}</option>}
                {parts.boxes.filter((b) => b.boxId !== place.id).map((b) => <option key={b.boxId} value={b.boxId}>{t("ne.fromBox", { name: b.name ?? b.boxId, n: b.qty })}</option>)}
              </select>
              <button type="button" className="mk-button" disabled={busy} onClick={() => void run(async () => {
                await put(parts, place, Number(count), from); setParts(null); setRound((r) => r + 1);
              })}>{t("ne.putInto", { name: place.name })}</button>
              <button type="button" className="mk-button mk-button--ghost" onClick={() => setParts(null)}>{t("mt.cancel")}</button>
            </div>
          </div>
        ) : (<>
          <p className="mk-panel__hint">{t("ne.hintThings")}</p>
          <CameraScanner key={round} auto onFound={scanned} />
          {/* a scanner gun types the code and ends with Enter */}
          <form className="mk-form" onSubmit={(e) => {
            e.preventDefault(); const v = typed.trim(); if (!v) return; setTyped("");
            void run(() => thingOf(v, t).then((x) => take(x, place)));
          }}>
            <input className="mk-input" placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
              aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
            <button type="submit" className="mk-button mk-button--ghost" disabled={busy || !typed.trim()}>{t("sc.open")}</button>
          </form>
          <details className="mk-history">
            <summary>{t("ne.findThing")}</summary>
            <TargetPicker tenantId={place.tenantId} camera={false} skip={place.id} kinds={place.kind === "box" ? ["unit", "box"] : ["unit"]}
              onPick={async (x) => { await take(await thingById(place.tenantId, x.kind, x.id), place); }} />
          </details>
        </>)}
      </>)}
      {error && <p className="mk-error" role="alert">{error}</p>}

      <DoneList title={t("ne.done", { n: done.length })} done={done} setDone={setDone} run={run} />
    </div>
  );
}

/** What was moved here, newest first, each with its undo. */
export function DoneList({ title, done, setDone, run }: {
  title: string; done: Done[]; setDone: React.Dispatch<React.SetStateAction<Done[]>>; run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const { t } = useT();
  if (!done.length) return null;
  return (
    <div className="mk-intake__done">
      <h2 className="mk-panel__title">{title}</h2>
      <ul className="mk-list">
        {done.map((x, i) => (
          <li key={`${done.length - i}`}><span>{x.text}</span>{x.undo && <>{" "}
            <button type="button" className="mk-linkbutton" onClick={() => void run(async () => {
              await x.undo!(); setDone((d) => d.filter((y) => y !== x));
            })}>{t("ne.undo")}</button></>}</li>
        ))}
      </ul>
    </div>
  );
}
