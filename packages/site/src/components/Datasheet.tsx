import * as React from "react";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A value as people read it: 20 V, 100–240 V, 4.5 A. */
const shown = (v: m.SheetView["values"][number]) => {
  const n = v.value ?? (v.min !== undefined || v.max !== undefined ? `${v.min ?? ""}–${v.max ?? ""}` : "");
  return [n, v.unit].filter(Boolean).join(" ");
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
  const { t } = useT();
  return (
    <>
      {view.description && <p>{view.description}</p>}
      {view.values.length > 0 && (
        <table className="mk-table">
          <thead><tr><th>{t("ds.name")}</th><th>{t("ds.value")}</th></tr></thead>
          <tbody>{view.values.map((v, i) => <tr key={i}><td>{v.name}</td><td className="mk-num">{shown(v)}</td></tr>)}</tbody>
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

/**
 * An article's datasheet (ADR-0026): a table for people, Turtle for agents.
 * An admin edits the Turtle; a proposal (from claude.ai) waits to be accepted.
 */
export function Datasheet({ tenantId, articleId, name, admin, sheet, proposed, onChanged }: {
  tenantId: string; articleId: string; name: string; admin: boolean;
  sheet: m.SheetRow | null; proposed: m.SheetRow | null; onChanged: () => void;
}) {
  const { t } = useT();
  const [editing, setEditing] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true); setError(null); setDone(null);
    try { await f(); setDone(ok); setEditing(null); onChanged(); } catch (e) { setError(message(e)); }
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
      ) : !proposed && <p className="mk-muted">{t("ds.none")}</p>}
      {editing === null ? (
        <div className="mk-toolbar mk-noprint">
          {sheet && <button type="button" className="mk-button mk-button--ghost" onClick={() => download(sheet.ttl, name)}>{t("ds.download")}</button>}
          {admin && <button type="button" className="mk-button mk-button--ghost" onClick={() => { setDone(null); setEditing(sheet?.ttl ?? proposed?.ttl ?? ""); }}>{t("ds.edit")}</button>}
        </div>
      ) : (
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
