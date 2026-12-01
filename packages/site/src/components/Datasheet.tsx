import * as React from "react";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";
import { Markdown } from "../lib/markdown";
import { characteristicByIri } from "@dlab5/maker-5-core";
import { SheetForm, unitLabel } from "./SheetForm";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A value as people read it: 20 V, 100–240 V, 4.5 A; a choice by its name, yes or no (ADR-0031). */
const shown = (v: m.SheetView["values"][number], lang: string, t: (k: string) => string) => {
  const c = v.propertyID ? characteristicByIri(v.propertyID) : undefined;
  let n = v.value ?? (v.min !== undefined || v.max !== undefined ? `${v.min ?? ""}–${v.max ?? ""}` : "");
  if (c?.kind === "choice") { const x = c.choices?.find((y) => y.code === n); if (x) n = x.label[lang] ?? x.label.en ?? n; }
  if (c?.kind === "yesno") n = n === "true" ? t("ds.form.yes") : n === "false" ? t("ds.form.no") : n;
  return [n, v.unit || (c ? unitLabel(c) : "")].filter(Boolean).join(" ");
};
const nameOf = (v: m.SheetView["values"][number], lang: string) => {
  const c = v.propertyID ? characteristicByIri(v.propertyID) : undefined;
  return c ? c.label[lang] ?? c.label.en ?? v.name : v.name;
};

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "article";

function download(ttl: string, name: string) {
  const url = URL.createObjectURL(new Blob([ttl], { type: "text/turtle" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug(name)}.datasheet.ttl`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Table({ view }: { view: m.SheetView }) {
  const { t, lang } = useT();
  return (
    <>
      {view.description && <p>{view.description}</p>}
      {view.values.length > 0 && (
        <table className="mk-table">
          <thead><tr><th>{t("ds.name")}</th><th>{t("ds.value")}</th></tr></thead>
          <tbody>{view.values.map((v, i) => <tr key={i}><td>{nameOf(v, lang)}</td><td className="mk-num">{shown(v, lang, t)}</td></tr>)}</tbody>
        </table>
      )}
      {view.interfaces.length > 0 && <p><strong>{t("ds.interfaces")}:</strong> {view.interfaces.join(" · ")}</p>}
      {view.pins.length > 0 && (
        <table className="mk-table">
          <thead><tr><th>#</th><th>{t("ds.pins")}</th><th>{t("ds.role")}</th></tr></thead>
          <tbody>{view.pins.map((p, i) => <tr key={i}><td className="mk-num">{p.number ?? ""}</td><td>{p.name}</td><td>{p.role ?? ""}</td></tr>)}</tbody>
        </table>
      )}
      {view.url && <p><a href={view.url} target="_blank" rel="noreferrer">{t("ds.source")}</a></p>}
    </>
  );
}

/** The Markdown editor: write, or look at it as it will show. */
function MdEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useT();
  const [look, setLook] = React.useState(false);
  return (
    <div className="mk-mdedit">
      <div className="mk-mdedit__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!look} className={`mk-linkbutton${look ? "" : " mk-on"}`} onClick={() => setLook(false)}>{t("ds.md.write")}</button>
        <button type="button" role="tab" aria-selected={look} className={`mk-linkbutton${look ? " mk-on" : ""}`} onClick={() => setLook(true)}>{t("ds.md.preview")}</button>
      </div>
      {look ? (value.trim() ? <Markdown text={value} /> : <p className="mk-muted">{t("ds.md.empty")}</p>)
        : <textarea className="mk-input mk-ttl" rows={16} value={value} onChange={(e) => onChange(e.target.value)}
            placeholder={t("ds.md.placeholder")} aria-label={t("ds.md.edit")} />}
    </div>
  );
}

/**
 * An article's datasheet (ADR-0026): a table for people, Turtle for agents,
 * and, beside them, the datasheet as Markdown text and as PDFs. An admin
 * edits the Turtle and the text; anyone in the organisation adds a PDF; a
 * proposal (from claude.ai) waits to be accepted.
 */
export function Datasheet({ tenantId, articleId, name, admin, sheet, proposed, md, files = [], category = "other", connectors, onChanged }: {
  tenantId: string; articleId: string; name: string; admin: boolean;
  sheet: m.SheetRow | null; proposed: m.SheetRow | null;
  md?: m.Article["sheetMd"]; files?: m.ArticleFile[]; category?: string; connectors?: m.PickedConnector[]; onChanged: () => void;
}) {
  const [filling, setFilling] = React.useState(false);
  const { t } = useT();
  const [editing, setEditing] = React.useState<string | null>(null);
  const [writing, setWriting] = React.useState<string | null>(null);
  const pdfInput = React.useRef<HTMLInputElement>(null);
  const pdfs = files.filter((f) => f.kind === "datasheet");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true); setError(null); setDone(null);
    try { await f(); setDone(ok); setEditing(null); setWriting(null); onChanged(); } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="mk-sheetdata">
      <h3 className="mk-panel__sub">{t("ds.title")}</h3>
      {proposed && (
        <div className="mk-fieldset">
          <p><span className="mk-pill mk-pill--warn">{t("mt.proposed")}</span>{" "}
            {t("ds.proposed", { by: proposed.by, at: proposed.at.slice(0, 10) })}</p>
          <Table view={proposed.view} />
          <div className="mk-toolbar">
            {admin ? (
              <>
                <button type="button" className="mk-button" disabled={busy} onClick={() => run(() => m.acceptDatasheet(tenantId, articleId), t("ds.saved"))}>{t("ds.accept")}</button>
                <button type="button" className="mk-button mk-button--ghost" disabled={busy} onClick={() => run(() => m.dropDatasheet(tenantId, articleId), t("mt.proposed.dropped"))}>{t("ds.drop")}</button>
              </>
            ) : <span className="mk-muted">{t("ds.adminonly")}</span>}
            <button type="button" className="mk-button mk-button--ghost" onClick={() => download(proposed.ttl, name)}>{t("ds.download")}</button>
          </div>
        </div>
      )}
      {sheet ? (
        <>
          <Table view={sheet.view} />
          <p className="mk-muted">{t("ds.by", { by: sheet.acceptedBy ?? sheet.by, at: sheet.at.slice(0, 10) })}</p>
        </>
      ) : !proposed && !md && !pdfs.length && <p className="mk-muted">{t("ds.none")}</p>}
      {md && writing === null && (
        <>
          <Markdown text={md.md} />
          <p className="mk-muted">{t("ds.by", { by: md.by, at: md.at.slice(0, 10) })}</p>
        </>
      )}
      {pdfs.length > 0 && (
        <ul className="mk-docs__list">
          {pdfs.map((f) => (
            <li key={f.id}>
              <button type="button" className="mk-linkbutton" onClick={() => void m.articleFileUrl(tenantId, articleId, f.id)
                .then((x) => window.location.assign(x.url), (e) => setError(message(e)))}>{f.name}</button>
              <span className="mk-muted"> · {Math.max(1, Math.round(f.size / 1024))} KB · {f.at.slice(0, 10)}</span>
            </li>
          ))}
        </ul>
      )}
      {writing !== null && (
        <div className="mk-field">
          <MdEditor value={writing} onChange={setWriting} />
          <p className="mk-muted">{t("ds.md.hint")}</p>
          <div className="mk-toolbar">
            <button type="button" className="mk-button" disabled={busy} onClick={() => run(() => m.saveSheetMd(tenantId, articleId, writing), t("ds.saved"))}>{t("ds.save")}</button>
            <button type="button" className="mk-button mk-button--ghost" onClick={() => { setWriting(null); setError(null); }}>{t("ds.cancel")}</button>
          </div>
        </div>
      )}
      <input ref={pdfInput} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => {
        const file = e.target.files?.[0]; e.target.value = "";
        if (file) void run(() => m.uploadArticleDoc(tenantId, articleId, file, "datasheet"), t("ds.pdf.added", { name: file.name }));
      }} />
      {filling && (
        <SheetForm tenantId={tenantId} articleId={articleId} category={category} view={sheet?.view ?? proposed?.view ?? null} connectors={connectors}
          onSaved={(note) => { setFilling(false); setDone(note); onChanged(); }} onCancel={() => setFilling(false)} />
      )}
      {editing === null ? (writing === null && !filling && (
        <div className="mk-toolbar mk-noprint">
          {admin && <button type="button" className="mk-button" onClick={() => { setDone(null); setFilling(true); }}>{t("ds.form.fill")}</button>}
          {sheet && <button type="button" className="mk-button mk-button--ghost" onClick={() => download(sheet.ttl, name)}>{t("ds.download")}</button>}
          {admin && <button type="button" className="mk-button mk-button--ghost" onClick={() => { setDone(null); setEditing(sheet?.ttl ?? proposed?.ttl ?? ""); }}>{t("ds.edit")}</button>}
          {admin && <button type="button" className="mk-button mk-button--ghost" onClick={() => { setDone(null); setWriting(md?.md ?? ""); }}>{t("ds.md.edit")}</button>}
          <button type="button" className="mk-button mk-button--ghost" disabled={busy} onClick={() => pdfInput.current?.click()}>{busy ? "…" : t("ds.pdf.upload")}</button>
        </div>
      )) : (
        <div className="mk-field">
          <textarea className="mk-input mk-ttl" rows={14} spellCheck={false} value={editing} onChange={(e) => setEditing(e.target.value)} />
          <p className="mk-muted">{t("ds.hint")}</p>
          <div className="mk-toolbar">
            <button type="button" className="mk-button" disabled={busy} onClick={() => run(() => m.saveDatasheet(tenantId, articleId, editing), t("ds.saved"))}>{t("ds.save")}</button>
            <button type="button" className="mk-button mk-button--ghost" onClick={() => { setEditing(null); setError(null); }}>{t("ds.cancel")}</button>
          </div>
        </div>
      )}
      {error && <p className="mk-error">{error}</p>}
      {done && <p className="mk-muted">{done}</p>}
    </div>
  );
}
