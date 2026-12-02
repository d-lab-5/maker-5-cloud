import * as React from "react";
import { templateFor, type Characteristic } from "@dlab5/maker-5-core";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";
import { formFrom, sheetTurtle, type FormValue, type OtherValue } from "../lib/sheetTurtle";

/** The units a value outside the template may take (the shape's list). */
const UNITS: Array<[string, string]> = [
  ["", "—"], ["VLT", "V"], ["2Z", "mV"], ["AMP", "A"], ["4K", "mA"], ["WTT", "W"], ["KWT", "kW"], ["MMT", "mm"], ["CMT", "cm"],
  ["MTR", "m"], ["GRM", "g"], ["KGM", "kg"], ["HTZ", "Hz"], ["KHZ", "kHz"], ["MHZ", "MHz"], ["A86", "GHz"], ["OHM", "Ω"],
  ["CEL", "°C"], ["E09", "mAh"], ["AMH", "Ah"], ["4L", "MB"], ["E34", "GB"], ["C62", "#"], ["LUM", "lm"], ["KEL", "K"],
  ["M46", "rpm"], ["NU", "N·m"], ["P1", "%"], ["MMK", "mm²"], ["INH", "in"], ["DD", "°"], ["SEC", "s"], ["BAR", "bar"],
];
/** Choices that are connectors: saving one also sets it on the article, on
 *  this side. A cell's size and a bulb's base are plugs; the cells a device
 *  takes are its holder, a socket. */
export const AS_CONNECTOR: Record<string, "plug" | "socket"> = { "cell-size": "plug", "lamp-base": "plug", "battery-holder": "socket" };
export const unitLabel = (c: Pick<Characteristic, "unitCode" | "unitText">) =>
  c.unitText ?? UNITS.find(([code]) => code === c.unitCode)?.[1] ?? "";

/**
 * A datasheet filled as a form (ADR-0031): the fields of the article's
 * category, then the values outside it. Saving writes the Turtle and goes
 * through the same check as Turtle typed by hand. A battery's size is also
 * its connector, as a plug.
 */
export function SheetForm({ tenantId, articleId, category, view, connectors, onSaved, onCancel }: {
  tenantId: string; articleId: string; category: string; view: m.SheetView | null;
  connectors?: m.PickedConnector[]; onSaved: (note: string) => void; onCancel: () => void;
}) {
  const { t, lang } = useT();
  const fields = React.useMemo(() => templateFor(category), [category]);
  const start = React.useMemo(() => formFrom(fields, view?.values ?? []), [fields, view]);
  const [form, setForm] = React.useState<Record<string, FormValue>>(start.form);
  const [others, setOthers] = React.useState<OtherValue[]>(start.others);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = (c: Characteristic) => c.label[lang] ?? c.label.en ?? c.code;
  const set = (code: string, k: keyof FormValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [code]: { ...f[code], [k]: e.target.value } }));
  const setOther = (i: number, k: keyof OtherValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setOthers((o) => o.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const ttl = sheetTurtle(fields, form, others, { url: view?.url, description: view?.description, interfaces: view?.interfaces ?? [], pins: view?.pins ?? [] });
      await m.saveDatasheet(tenantId, articleId, ttl);
      // a battery's size or a bulb's base is the connector its holder takes (ADR-0029)
      let note = t("ds.saved");
      const add = Object.entries(AS_CONNECTOR).filter(([code]) => fields.some((c) => c.code === code))
        .map(([code, side]) => ({ c: form[code]?.value ?? "", side }))
        .filter((x) => Boolean(x.c) && !(connectors ?? []).some((y) => y.c === x.c && y.side === x.side));
      if (add.length) {
        await m.articleConnectors(tenantId, articleId, [...(connectors ?? []), ...add]);
        note = t("ds.form.sizeSet");
      }
      onSaved(note);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const input = (c: Characteristic) => {
    const v = form[c.code] ?? {};
    const unit = unitLabel(c);
    if (c.kind === "choice") {
      return (
        <select className="mk-select" value={v.value ?? ""} onChange={set(c.code, "value")} aria-label={name(c)}>
          <option value="">—</option>
          {(c.choices ?? []).map((x) => <option key={x.code} value={x.code}>{x.label[lang] ?? x.label.en ?? x.code}</option>)}
        </select>
      );
    }
    if (c.kind === "yesno") {
      return (
        <select className="mk-select" value={v.value ?? ""} onChange={set(c.code, "value")} aria-label={name(c)}>
          <option value="">—</option><option value="true">{t("ds.form.yes")}</option><option value="false">{t("ds.form.no")}</option>
        </select>
      );
    }
    if (c.kind === "range") {
      // one value, or a range: from … to
      return (
        <span className="mk-sheetform__range">
          <input className="mk-input mk-input--num" inputMode="decimal" value={v.value ?? ""} onChange={set(c.code, "value")} aria-label={name(c)} placeholder={t("ds.form.one")} />
          <span className="mk-muted">{t("ds.form.or")}</span>
          <input className="mk-input mk-input--num" inputMode="decimal" value={v.min ?? ""} onChange={set(c.code, "min")} aria-label={`${name(c)} min`} placeholder={t("ds.form.min")} disabled={Boolean(v.value)} />
          <span>–</span>
          <input className="mk-input mk-input--num" inputMode="decimal" value={v.max ?? ""} onChange={set(c.code, "max")} aria-label={`${name(c)} max`} placeholder={t("ds.form.max")} disabled={Boolean(v.value)} />
          {unit && <span>{unit}</span>}
        </span>
      );
    }
    return (
      <span className="mk-sheetform__range">
        <input className={`mk-input${c.kind === "number" ? " mk-input--num" : ""}`} inputMode={c.kind === "number" ? "decimal" : undefined}
          value={v.value ?? ""} onChange={set(c.code, "value")} aria-label={name(c)} maxLength={200} />
        {unit && <span>{unit}</span>}
      </span>
    );
  };

  return (
    <div className="mk-field mk-sheetform">
      <p className="mk-muted">{t("ds.form.hint")}</p>
      <dl className="mk-sheetform__fields">
        {fields.map((c) => (
          <div key={c.code} className="mk-sheetform__row">
            <dt><label>{name(c)}</label>{c.match?.kind === "exact" && <span className="mk-muted" title={c.match.iri}> · Brick</span>}</dt>
            <dd>{input(c)}</dd>
          </div>
        ))}
      </dl>
      <h4 className="mk-panel__sub">{t("ds.form.others")}</h4>
      {others.map((o, i) => (
        <div key={i} className="mk-toolbar">
          <input className="mk-input" value={o.name} onChange={setOther(i, "name")} placeholder={t("ds.name")} aria-label={t("ds.name")} maxLength={120} />
          <input className="mk-input mk-input--num" value={o.value ?? (o.min || o.max ? `${o.min ?? ""}–${o.max ?? ""}` : "")}
            onChange={(e) => setOthers((xs) => xs.map((x, j) => (j === i ? { ...x, value: e.target.value, min: undefined, max: undefined } : x)))}
            placeholder={t("ds.value")} aria-label={t("ds.value")} />
          <select className="mk-select" value={o.unitCode ?? ""} onChange={setOther(i, "unitCode")} aria-label={t("ds.form.unit")}>
            {UNITS.map(([code, l]) => <option key={code} value={code}>{l}</option>)}
          </select>
          <button type="button" className="mk-linkbutton" onClick={() => setOthers((xs) => xs.filter((_, j) => j !== i))}>{t("ds.form.remove")}</button>
        </div>
      ))}
      <p><button type="button" className="mk-linkbutton" onClick={() => setOthers((xs) => [...xs, { name: "" }])}>{t("ds.form.add")}</button></p>
      <div className="mk-toolbar">
        <button type="button" className="mk-button" disabled={busy} onClick={() => void save()}>{busy ? "…" : t("ds.save")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={onCancel}>{t("ds.cancel")}</button>
      </div>
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}
