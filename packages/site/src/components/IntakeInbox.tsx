import * as React from "react";
import { CATEGORY_CODES, categoryName } from "@dlab5/maker-5-core";
import * as m from "../lib/materials";
import type { Article } from "../lib/materials";
import type { LabelItem, Layout } from "./Labels";
import { labelItems } from "../lib/labels";
import { useT } from "../lib/i18n";

/**
 * The intake waiting to be checked in (ADR-0022 in maker-5-shared), on the
 * Materials page: what was scanned at the shelf, as the edge's agent described
 * it. Anyone looks, changes the description and drops an item; an admin with
 * two-step sign-in checks it in, here on the phone as on the edge.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const WHAT = ["device", "box", "bulk"] as const;
type What = (typeof WHAT)[number];
const mark = (x: m.IntakeItem) => (!x.code ? "?" : x.code.kind === "m5" ? `${m.markOf(x.family)} ${x.code.value}` : x.code.value);

/** A place picked from the organisation's boxes, filtered as typed (a check-in without a scan). */
function PlacePick({ tenantId, value, onChange, label }: { tenantId: string; value: string; onChange: (id: string, name: string) => void; label: string }) {
  const { t } = useT();
  const [places, setPlaces] = React.useState<m.Box[]>([]);
  const [find, setFind] = React.useState("");
  React.useEffect(() => { m.boxes(tenantId).then(setPlaces).catch(() => setPlaces([])); }, [tenantId]);
  const shown = places.filter((b) => b.id === value || !find.trim()
    || `${b.name} ${b.parentName ?? ""} ${t(`bx.kind.${b.kind}`)}`.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40);
  return (
    <>
      <label className="mk-field">{label}
        <input className="mk-input" type="search" value={find} placeholder={t("bx.search")} autoComplete="off" onChange={(e) => setFind(e.target.value)} />
      </label>
      <select className="mk-select" value={value} aria-label={label}
        onChange={(e) => onChange(e.target.value, places.find((b) => b.id === e.target.value)?.name ?? "")}>
        <option value="">{t("or.checkin.pick")}</option>
        {shown.map((b) => <option key={b.id} value={b.id}>{b.name} · {t(`bx.kind.${b.kind}`)}{b.parentName ? ` · ${b.parentName}` : ""}</option>)}
      </select>
    </>
  );
}

export function IntakeInbox({ tenantId, admin, onLabels }: { tenantId: string; admin: boolean; onLabels?: (items: LabelItem[], layout: Layout) => void }) {
  const { t } = useT();
  const [items, setItems] = React.useState<m.IntakeItem[] | null>(null);
  const [lines, setLines] = React.useState<m.OrderLine[]>([]);
  const [open, setOpen] = React.useState("");
  const [line, setLine] = React.useState("");          // the expected line being checked in
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    m.intake(tenantId).then(setItems).catch((e) => setError(message(e)));
    m.orders(tenantId).then(setLines).catch(() => setLines([]));
  }, [tenantId]);
  const drop = (l: m.OrderLine) => { setError(""); m.orderDrop(tenantId, l.id).then(load).catch((e) => setError(message(e))); };
  React.useEffect(load, [load]);

  if (!items) return <p className="mk-muted">{error || t("ib.loading")}</p>;
  return (
    <div className="mk-intakebox">
      <p className="mk-panel__hint">{t("ib.lead", { n: items.length })}{" "}
        <a href="/scan/?mode=intake">{t("ib.scan")}</a> · <a href="/scan/?mode=ask">{t("ask.title")}</a></p>
      {!admin && items.length > 0 && <p className="mk-muted">{t("ib.adminonly")}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}
      <ul className="mk-list mk-intakebox__list">
        {items.map((x) => (
          <li key={x.id} className={x.id === open ? "is-open" : ""}>
            <button type="button" className="mk-intakebox__row" onClick={() => setOpen(x.id === open ? "" : x.id)} aria-expanded={x.id === open}>
              <code className="mk-id">{mark(x)}</code>{" "}
              {x.ask && <span className="mk-pill">{t("ask.pill")}</span>}{" "}
              <b>{x.known ? t("ib.known", { name: x.known.name ?? x.known.id })
                : x.suggestion ? `${t(`ib.what.${x.suggestion.what}`)}: ${x.suggestion.article?.name ?? ""}` : t(x.ask ? "ask.notYet" : "ib.notYet")}</b>
              <span className="mk-muted">{x.placeName ? ` · ${x.placeName}` : ""}{x.note ? ` · ${x.note}` : ""}{x.qty ? ` · ${x.qty}` : ""}
                {x.photos.length ? ` · ${t("in.photos", { n: x.photos.length })}` : ""}</span>
            </button>
            {x.id === open && <Item tenantId={tenantId} id={x.id} admin={admin} lines={lines} onLabels={onLabels} onDone={() => { setOpen(""); load(); }} />}
          </li>
        ))}
      </ul>
      {lines.length > 0 && (
        <section className="mk-intakebox__expected" aria-label={t("or.expected")}>
          <h3>{t("or.expected")}</h3>
          <p className="mk-panel__hint">{t("or.lead")}</p>
          <ul className="mk-list">
            {lines.map((l) => (
              <li key={l.id} className={l.id === line ? "is-open" : ""}>
                <b>{l.title}</b>{" "}
                <span className="mk-muted">· {l.arrived ? `${l.arrived}/${l.qty}` : `× ${l.qty}`} · {l.orderedAt ?? l.at.slice(0, 10)} · {l.supplier}
                  {" "}· {l.articleName ?? t("or.new")}</span>{" "}
                {admin && <><button type="button" className="mk-linkbutton" aria-expanded={l.id === line}
                  onClick={() => setLine(l.id === line ? "" : l.id)}>{t("or.checkin")}</button>{" · "}</>}
                <button type="button" className="mk-linkbutton" onClick={() => drop(l)}>{t("or.drop")}</button>
                {l.id === line && <LineCheckIn tenantId={tenantId} line={l} onLabels={onLabels}
                  onClose={() => setLine("")} onDone={load} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Item({ tenantId, id, admin, lines, onLabels, onDone }: {
  tenantId: string; id: string; admin: boolean; lines: m.OrderLine[]; onLabels?: (items: LabelItem[], layout: Layout) => void; onDone: () => void;
}) {
  const { t, lang } = useT();
  const [got, setGot] = React.useState<Awaited<ReturnType<typeof m.intakeGet>> | null>(null);
  const [what, setWhat] = React.useState<What | "">("");
  const [find, setFind] = React.useState("");
  const [found, setFound] = React.useState<Article[]>([]);
  const [articleId, setArticleId] = React.useState("");
  const [lineId, setLineId] = React.useState("");
  const [f, setF] = React.useState({ name: "", category: "", manufacturer: "", mpn: "", serial: "", qty: "", boxName: "", note: "" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [done, setDone] = React.useState("");
  // a "What is this?" item (ADR-0028): where it goes is said here, and a label follows
  const [place, setPlace] = React.useState({ id: "", name: "" });
  const [made, setMade] = React.useState<{ kind: "unit" | "box" | "article"; id: string; articleId?: string; title: string } | null>(null);

  React.useEffect(() => {
    m.intakeGet(tenantId, id).then((g) => {
      setGot(g);
      const s = g.item.suggestion, a = s?.article ?? {};
      setWhat(s?.what ?? (g.item.family === "dhc" ? "device" : ""));
      setArticleId(s?.articleId ?? "");
      setLineId(s?.orderLineId ?? "");
      setFind(g.article?.name ?? "");
      setF({
        name: a.name ?? "", category: a.category ?? "", manufacturer: a.manufacturer ?? "", mpn: a.mpn ?? "",
        serial: s?.serial ?? "", qty: String(s?.qty ?? g.item.qty ?? ""), boxName: s?.boxName ?? "", note: (s as m.IntakeSuggestion | undefined)?.note ?? "",
      });
    }).catch((e) => setError(message(e)));
  }, [tenantId, id]);

  // the stock once, then filtered as it is typed ("ada" finds every AC adapter)
  const [stock, setStock] = React.useState<Article[]>([]);
  React.useEffect(() => { m.articles(tenantId).then(setStock).catch(() => setStock([])); }, [tenantId]);
  React.useEffect(() => {
    if (articleId || !find.trim()) { setFound([]); return; }
    setFound(stock.filter((a) => m.matchesQuery(a, find, lang)).slice(0, 12));
  }, [stock, find, articleId, lang]);

  if (!got) return <p className="mk-muted">{error || t("ib.loading")}</p>;
  const x = got.item;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const suggestion = (): m.IntakeSuggestion | undefined => {
    if (x.known || !what) return undefined;
    const out: m.IntakeSuggestion = { what, ...(lineId ? { orderLineId: lineId } : {}) };
    if (articleId) out.articleId = articleId;
    else out.article = { name: f.name.trim() || find.trim(), category: f.category.trim() || "other", manufacturer: f.manufacturer.trim() || undefined, mpn: f.mpn.trim() || undefined };
    if (what === "device" && f.serial.trim()) out.serial = f.serial.trim();
    if (what !== "device" && f.qty) out.qty = Number(f.qty);
    if (what === "box" && f.boxName.trim()) out.boxName = f.boxName.trim();
    if (f.note.trim()) out.note = f.note.trim();
    return out;
  };
  const run = async (fn: () => Promise<unknown>, after?: string) => {
    setError(""); setBusy(true);
    try { await fn(); if (after) setDone(after); else onDone(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const checkIn = () => {
    const s = suggestion();
    if (!x.known && !s) { setError(t("ib.sayWhat")); return; }
    if (!x.placeId && !place.id) { setError(t("ask.wherePlace")); return; }
    void run(async () => {
      const r = await m.intakeCheckIn(tenantId, id, s, x.placeId ? undefined : place.id);
      const where = x.placeName ?? place.name;
      setDone(x.known ? t("ib.done.moved", { place: where }) : t(`ib.done.${r.kind}`, { place: where }));
      if (!x.code) setMade({ kind: r.kind, id: r.id, articleId: r.articleId, title: s?.article?.name ?? find });
    }, undefined);
  };

  const labels = async () => {
    if (!made || !onLabels) return;
    setError("");
    try {
      const unit = made.kind === "unit";
      const target = { kind: unit ? "unit" as const : "article" as const, id: unit ? made.id : made.articleId ?? made.id, title: made.title };
      onLabels(await labelItems(tenantId, [target]), unit ? "smallbox" : "article");
    } catch (e) { setError(message(e)); }
  };
  if (done) return (
    <div className="mk-intakebox__item"><p role="status">{done}</p>
      <div className="mk-toolbar">
        {made && onLabels && <button type="button" className="mk-button" onClick={() => void labels()}>{t("mt.labels")}</button>}
        <button type="button" className={made ? "mk-button mk-button--ghost" : "mk-button"} onClick={onDone}>{t("ib.next")}</button>
      </div>
      {error && <p className="mk-error" role="alert">{error}</p>}</div>
  );
  return (
    <form className="mk-form mk-intakebox__item" onSubmit={(e) => { e.preventDefault(); checkIn(); }}>
      {got.photos.length > 0 && (
        <div className="mk-intakebox__photos">
          {got.photos.map((p) => <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer"><img src={p.url} alt={t("ib.photo")} /></a>)}
        </div>
      )}
      {x.ask && <p>{x.note ? <q>{x.note}</q> : null} <span className="mk-muted">{t("ask.askedBy", { by: x.by, at: x.at.slice(0, 10) })}</span></p>}
      {x.known ? <p>{t("ib.knownMove", { name: x.known.name ?? x.known.id, place: x.placeName ?? "" })}</p> : (
        <>
          {lines.length > 0 && (
            <label className="mk-field">{t("or.from")}
              <select className="mk-input" value={lineId} onChange={(e) => {
                const l = lines.find((x) => x.id === e.target.value);
                setLineId(l?.id ?? "");
                if (!l) return;
                setWhat(l.what);
                if (l.articleId) { setArticleId(l.articleId); setFind(l.articleName ?? l.title); }
                else {
                  setArticleId(""); setFind("");
                  setF((v) => ({ ...v, name: l.article?.name ?? l.title, category: l.article?.category ?? v.category,
                    manufacturer: l.article?.manufacturer ?? v.manufacturer, mpn: l.article?.mpn ?? v.mpn }));
                }
                setF((v) => ({ ...v, qty: String(Math.max(1, l.qty - l.arrived)) }));
              }}>
                <option value="">{t("or.none")}</option>
                {lines.map((l) => <option key={l.id} value={l.id}>{l.title.slice(0, 60)} × {l.qty - l.arrived} ({l.orderedAt ?? ""})</option>)}
              </select></label>
          )}
          <div className="mk-seg" role="radiogroup" aria-label={t("ib.what")}>
            {WHAT.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={what === w}
                className={what === w ? "mk-seg__option mk-seg__option--on" : "mk-seg__option"} onClick={() => setWhat(w)}>{t(`ib.what.${w}`)}</button>
            ))}
          </div>
          <label className="mk-field">{t("ib.article")}
            <input className="mk-input" value={find} placeholder={t("ib.find")} autoComplete="off"
              onChange={(e) => { setFind(e.target.value); setArticleId(""); }} /></label>
          {found.length > 0 && (
            <ul className="mk-list mk-intakebox__found">
              {found.map((a) => (
                <li key={a.id}><button type="button" className="mk-linkbutton" onClick={() => { setArticleId(a.id); setFind(a.name); setFound([]); }}>
                  {a.name} <span className="mk-muted">· {categoryName(a.category, lang)} · {a.free}</span></button></li>
              ))}
            </ul>
          )}
          {!articleId && (
            <>
              <label className="mk-field">{t("ib.name")}<input className="mk-input" maxLength={120} value={f.name} onChange={set("name")} /></label>
              <label className="mk-field">{t("ib.category")}
                <input className="mk-input" list="mk-intake-cats" value={f.category} onChange={set("category")} />
                <datalist id="mk-intake-cats">{CATEGORY_CODES.map((c) => <option key={c} value={c}>{categoryName(c, lang, true)}</option>)}</datalist></label>
              <label className="mk-field">{t("ib.maker")}<input className="mk-input" maxLength={80} value={f.manufacturer} onChange={set("manufacturer")} /></label>
              <label className="mk-field">{t("ib.mpn")}<input className="mk-input" maxLength={80} value={f.mpn} onChange={set("mpn")} /></label>
            </>
          )}
          {what === "device" && <label className="mk-field">{t("ib.serial")}<input className="mk-input" maxLength={80} value={f.serial} onChange={set("serial")} /></label>}
          {what && what !== "device" && <label className="mk-field">{t("in.qty")}<input className="mk-input mk-input--num" type="number" min={1} value={f.qty} onChange={set("qty")} /></label>}
          {what === "box" && <label className="mk-field">{t("ib.boxName")}<input className="mk-input" maxLength={120} value={f.boxName} onChange={set("boxName")} /></label>}
          <label className="mk-field">{t("ib.note")}<input className="mk-input" maxLength={500} value={f.note} onChange={set("note")} /></label>
        </>
      )}
      {admin && !x.placeId && !x.known && (
        <PlacePick tenantId={tenantId} value={place.id} label={t("ask.where")} onChange={(pid, name) => setPlace({ id: pid, name })} />
      )}
      {error && <p className="mk-error" role="alert">{error}</p>}
      <div className="mk-actions">
        {admin && <button type="submit" className="mk-button" disabled={busy}>{t("ib.checkIn")}</button>}
        {!x.known && <button type="button" className="mk-button mk-button--ghost" disabled={busy || !what}
          onClick={() => { const s = suggestion(); if (s) void run(() => m.intakeDescribe(tenantId, id, s), t("ib.kept")); }}>{t("ib.keep")}</button>}
        <button type="button" className="mk-button mk-button--ghost" disabled={busy} onClick={() => void run(() => m.intakeDrop(tenantId, id))}>{t("in.drop")}</button>
      </div>
    </form>
  );
}

/**
 * An expected line checked in here, without a scan (amends ADR-0023): where
 * it goes, how many came, the serials of devices, and for a new article its
 * name and kind. Then its labels, or the article.
 */
function LineCheckIn({ tenantId, line, onLabels, onClose, onDone }: {
  tenantId: string; line: m.OrderLine; onLabels?: (items: LabelItem[], layout: Layout) => void; onClose: () => void; onDone: () => void;
}) {
  const { t, lang } = useT();
  const rest = line.qty - (line.arrived ?? 0);
  const device = line.what === "device";
  const [places, setPlaces] = React.useState<m.Box[]>([]);
  const [find, setFind] = React.useState("");
  const [placeId, setPlaceId] = React.useState("");
  const [qty, setQty] = React.useState(String(rest));
  const [serials, setSerials] = React.useState("");
  const a = line.article ?? {};
  const [f, setF] = React.useState({ name: a.name ?? line.title.slice(0, 120), category: a.category ?? "other", manufacturer: a.manufacturer ?? "", mpn: a.mpn ?? "" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [done, setDone] = React.useState<Awaited<ReturnType<typeof m.orderCheckIn>> | null>(null);
  React.useEffect(() => { m.boxes(tenantId).then(setPlaces).catch(() => setPlaces([])); }, [tenantId]);
  const shown = places.filter((b) => b.id === placeId || !find.trim()
    || `${b.name} ${b.parentName ?? ""} ${t(`bx.kind.${b.kind}`)}`.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40);
  const list = serials.split("\n").map((x) => x.trim()).filter(Boolean);
  const name = line.articleName ?? f.name;

  const submit = async () => {
    setError(""); setBusy(true);
    try {
      const r = await m.orderCheckIn(tenantId, line.id, {
        placeId, qty: Number(qty) || undefined, serials: device && list.length ? list : undefined,
        article: line.articleId ? undefined : { name: f.name.trim(), category: f.category.trim() || "other",
          manufacturer: f.manufacturer.trim() || undefined, mpn: f.mpn.trim() || undefined },
      });
      setDone(r); onDone();
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const labels = async () => {
    if (!done || !onLabels) return;
    setError("");
    try {
      const targets = done.units.length
        ? done.units.map((id, i) => ({ kind: "unit" as const, id, title: name, sub: list[i] }))
        : [{ kind: "article" as const, id: done.articleId, title: name, sub: [f.manufacturer, f.mpn].filter(Boolean).join(" ") || undefined }];
      onLabels(await labelItems(tenantId, targets), done.units.length ? "smallbox" : "article");
    } catch (e) { setError(message(e)); }
  };

  if (done) return (
    <div className="mk-take" role="status">
      <p>{t("or.checkin.done", { n: done.qty, name, place: done.place.name })}</p>
      <div className="mk-toolbar">
        {onLabels && <button type="button" className="mk-button" onClick={() => void labels()}>{t("mt.labels")}</button>}
        <a className="mk-button mk-button--ghost" href={`/materials/?w=${tenantId}&a=${done.articleId}`}>{t("or.checkin.open")}</a>
        <button type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("nav.close")}</button>
      </div>
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
  return (
    <form className="mk-form mk-take" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label className="mk-field">{t("or.checkin.place")}
        <input className="mk-input" type="search" value={find} placeholder={t("bx.search")} autoComplete="off" onChange={(e) => setFind(e.target.value)} />
      </label>
      <select className="mk-select" value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label={t("or.checkin.place")} required>
        <option value="">{t("or.checkin.pick")}</option>
        {shown.map((b) => <option key={b.id} value={b.id}>{b.name} · {t(`bx.kind.${b.kind}`)}{b.parentName ? ` · ${b.parentName}` : ""}</option>)}
      </select>
      <label className="mk-field">{t("or.checkin.qty", { rest })}
        <input className="mk-input mk-input--num" type="number" min={1} max={rest} value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      {device && (
        <label className="mk-field">{t("or.checkin.serials")}
          <textarea className="mk-input" rows={Math.min(6, Math.max(2, rest))} value={serials} onChange={(e) => setSerials(e.target.value)} /></label>
      )}
      {!line.articleId && (
        <fieldset className="mk-fieldset">
          <legend>{t("or.checkin.new")}</legend>
          <label className="mk-field">{t("ib.name")}<input className="mk-input" maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="mk-field">{t("ib.category")}
            <input className="mk-input" list="mk-line-cats" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
            <datalist id="mk-line-cats">{CATEGORY_CODES.map((c) => <option key={c} value={c}>{categoryName(c, lang, true)}</option>)}</datalist></label>
          <label className="mk-field">{t("ib.maker")}<input className="mk-input" maxLength={80} value={f.manufacturer} onChange={(e) => setF({ ...f, manufacturer: e.target.value })} /></label>
          <label className="mk-field">{t("ib.mpn")}<input className="mk-input" maxLength={80} value={f.mpn} onChange={(e) => setF({ ...f, mpn: e.target.value })} /></label>
        </fieldset>
      )}
      <div className="mk-toolbar">
        <button type="submit" className="mk-button" disabled={busy || !placeId}>{busy ? "…" : t("or.checkin.go")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("mt.cancel")}</button>
      </div>
      {error && <p className="mk-error" role="alert">{error}</p>}
    </form>
  );
}
