import * as React from "react";
import { CameraScanner } from "./Scanner";
import { TargetPicker } from "./TargetPicker";
import * as m from "../lib/materials";
import { connectorName } from "@dlab5/maker-5-core";
import { useT } from "../lib/i18n";

/**
 * Link to (ADR-0030 in maker-5-shared): scan a thing, say how it serves
 * another (powers, connects, serves), scan the other; linked at once, on both.
 * Inside another thing is Put in, not a link. When both articles list their
 * connectors, it says whether they plug together.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
type End = { tenantId: string; id: string; name: string };
type Done = { text: string; warn?: string; undo: () => Promise<unknown> };

async function unitOf(raw: string, t: (k: string, v?: Record<string, string | number>) => string): Promise<End> {
  const r = await m.resolveCode(raw);
  if (r.status === "foreign") throw new Error(t("sc.foreign", { system: m.SYSTEM_NAMES[r.system] ?? r.system }));
  if (r.status !== "unit") throw new Error(r.status === "blank" ? t("ne.blank") : r.status === "unknown" ? t("ne.unknown") : t("lk.notUnit"));
  const d = await m.unit(r.tenantId, r.id);
  return { tenantId: r.tenantId, id: r.id, name: d.unit.name || d.article?.name || d.unit.serial || r.id };
}

export function LinkTo() {
  const { t, lang } = useT();
  const [from, setFrom] = React.useState<End | null>(null);
  const [rel, setRel] = React.useState<m.LinkRel>("powers");
  const [done, setDone] = React.useState<Done[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [typed, setTyped] = React.useState("");
  const last = React.useRef({ raw: "", at: 0 });

  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const scanned = (raw: string) => {
    const now = Date.now();
    if (raw === last.current.raw && now - last.current.at < 3000) return;   // the camera reads the same label again
    last.current = { raw, at: now };
    void run(async () => { setFrom(await unitOf(raw, t)); });
  };
  /** Link the first to the one picked or scanned second. */
  const link = async (a: End, x: End) => {
    const got = await m.linkUnit(x.tenantId, a.id, rel, x.id);
    const fits = got.connectors;
    const warn = fits && !fits.fits.length ? t("lk.noFit") : undefined;
    const ok = fits?.fits.length ? ` (${fits.fits.map((c) => connectorName(c, lang)).join(", ")})` : "";
    setDone((d) => [{ text: `${a.name} ${t(`lk.rel.${rel}`)} ${x.name}${ok}`, warn,
      undo: () => m.unlinkUnit(a.tenantId, a.id, rel, x.id) }, ...d].slice(0, 20));
    setFrom(null);
  };

  return (
    <div className="mk-card mk-intake">
      <p className="mk-panel__hint">{t("lk.hint")}</p>
      <div className="mk-seg" role="radiogroup" aria-label={t("lk.how")}>
        {m.LINK_RELS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={rel === r}
            className={`mk-seg__option${rel === r ? " mk-seg__option--on" : ""}`} onClick={() => setRel(r)}>{t(`lk.rel.${r}`)}</button>
        ))}
      </div>
      {from ? (
        <p><span className="mk-muted">{t("lk.from")}</span> <b>{from.name}</b> {t(`lk.rel.${rel}`)} …{" "}
          <button type="button" className="mk-linkbutton" onClick={() => setFrom(null)}>{t("mt.cancel")}</button></p>
      ) : <p className="mk-panel__hint">{t("lk.hintFrom")}</p>}
      {from && <p className="mk-panel__hint">{t("lk.hintTo")}</p>}
      {from ? (
        <TargetPicker key={from.id} tenantId={from.tenantId} kinds={["unit"]} skip={from.id}
          onPick={(x) => link(from, { tenantId: from.tenantId, id: x.id, name: x.name })} />
      ) : <>
        <CameraScanner key="from" auto onFound={scanned} />
        <form className="mk-form" onSubmit={(e) => { e.preventDefault(); const v = typed.trim(); if (v) { setTyped(""); scanned(v); } }}>
          <input className="mk-input" placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
            aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
          <button type="submit" className="mk-button mk-button--ghost" disabled={busy || !typed.trim()}>{t("sc.open")}</button>
        </form>
      </>}
      {error && <p className="mk-error" role="alert">{error}</p>}
      {done.length > 0 && (
        <div className="mk-intake__done">
          <h2 className="mk-panel__title">{t("lk.done", { n: done.length })}</h2>
          <ul className="mk-list">
            {done.map((x, i) => (
              <li key={i}><span>{x.text}</span>{x.warn && <span className="mk-error"> · {x.warn}</span>}{" "}
                <button type="button" className="mk-linkbutton" onClick={() => void run(async () => {
                  await x.undo(); setDone((d) => d.filter((_, j) => j !== i));
                })}>{t("ne.undo")}</button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
