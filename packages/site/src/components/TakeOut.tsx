import * as React from "react";
import { CameraScanner } from "./Scanner";
import { TargetPicker, useOrg } from "./TargetPicker";
import { DoneList } from "./Nest";
import { takeOut, thingById, thingOf, type Done, type Thing } from "../lib/things";
import { useT } from "../lib/i18n";

/**
 * Take out (ADR-0027 in maker-5-shared): scan one thing after another, each is
 * taken out of what it is in at once. A unit out of its device, or out of its
 * box (it is then with the person); a box out of its drawer or cabinet;
 * counted parts out of a box, after how many. Each line can be undone.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Parts = Extract<Thing, { kind: "article" }>;

export function TakeOut() {
  const { t } = useT();
  const [org, orgChoice] = useOrg();
  const [parts, setParts] = React.useState<Parts | null>(null);
  const [count, setCount] = React.useState("1");
  const [from, setFrom] = React.useState("");
  const [done, setDone] = React.useState<Done[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [typed, setTyped] = React.useState("");
  const [round, setRound] = React.useState(0);
  const last = React.useRef({ raw: "", at: 0 });

  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const out = async (x: Thing) => {
    if (x.kind === "article") {
      if (!x.boxes.length) throw new Error(t("out.noBox", { name: x.name }));
      setCount("1"); setFrom(x.boxes[0].boxId); setParts(x);
      return;
    }
    const line = await takeOut(x, t);
    setDone((d) => [line, ...d].slice(0, 30));
  };
  const scanned = (raw: string) => {
    const now = Date.now();
    const again = raw === last.current.raw && now - last.current.at < 3000;
    last.current = { raw, at: now };
    if (again) { setRound((r) => r + 1); return; }
    void run(async () => { try { await out(await thingOf(raw, t)); } finally { setRound((r) => r + 1); } });
  };

  return (
    <div className="mk-card mk-intake">
      {parts ? (
        <div className="mk-take">
          <p><span className="mk-muted">{t("out.parts")}</span> <b>{parts.name}</b></p>
          <div className="mk-toolbar">
            <input className="mk-input mk-input--num" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("ne.qty")} />
            <span>{parts.unit}</span>
            <select className="mk-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("ne.from")}>
              {parts.boxes.map((b) => <option key={b.boxId} value={b.boxId}>{t("ne.fromBox", { name: b.name ?? b.boxId, n: b.qty })}</option>)}
            </select>
            <button type="button" className="mk-button" disabled={busy} onClick={() => void run(async () => {
              const line = await takeOut(parts, t, Number(count), from);
              setDone((d) => [line, ...d].slice(0, 30)); setParts(null); setRound((r) => r + 1);
            })}>{t("un.takeout")}</button>
            <button type="button" className="mk-button mk-button--ghost" onClick={() => setParts(null)}>{t("mt.cancel")}</button>
          </div>
        </div>
      ) : (<>
        <p className="mk-panel__hint">{t("out.hint")}</p>
        <CameraScanner key={round} auto onFound={scanned} />
        <form className="mk-form" onSubmit={(e) => {
          e.preventDefault(); const v = typed.trim(); if (!v) return; setTyped("");
          void run(async () => out(await thingOf(v, t)));
        }}>
          <input className="mk-input" placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
            aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
          <button type="submit" className="mk-button mk-button--ghost" disabled={busy || !typed.trim()}>{t("sc.open")}</button>
        </form>
        <details className="mk-history">
          <summary>{t("ne.findThing")}</summary>
          {orgChoice}
          {org && <TargetPicker key={org} tenantId={org} camera={false} kinds={["unit", "box"]}
            onPick={async (x) => { await out(await thingById(org, x.kind, x.id)); }} />}
        </details>
      </>)}
      {error && <p className="mk-error" role="alert">{error}</p>}
      <DoneList title={t("out.done", { n: done.length })} done={done} setDone={setDone} run={run} />
    </div>
  );
}
