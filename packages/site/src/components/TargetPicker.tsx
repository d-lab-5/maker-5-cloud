import * as React from "react";
import { CameraScanner } from "./Scanner";
import * as m from "../lib/materials";
import { matchesQuery } from "../lib/articleFilter";
import { useT } from "../lib/i18n";

/**
 * Where a thing goes, or what it serves: scan the target's label, or find it
 * by a few words. Boxes are listed with where they sit; a unit is found by its
 * article (a PC, a TV), then picked among that article's units. No codes to
 * type: the camera reads them, the list names them.
 */

export type Target = { kind: "box" | "unit"; id: string; name: string; tenantId?: string };
type Kind = Target["kind"];

const LIMIT = 12;

export function TargetPicker({ tenantId, kinds, skip, onPick, auto = true, camera = true, anyTenant = false }: {
  tenantId: string; kinds: Kind[]; skip?: string; onPick: (t: Target) => void | Promise<void>; auto?: boolean;
  /** false: the list only, where the page has its own camera */
  camera?: boolean;
  /** a scanned label of another organisation of the person's is taken, with its tenant */
  anyTenant?: boolean;
}) {
  const { t, lang } = useT();
  const [q, setQ] = React.useState("");
  const [boxes, setBoxes] = React.useState<m.Box[]>([]);
  const [articles, setArticles] = React.useState<m.Article[]>([]);
  const [open, setOpen] = React.useState<string>("");          // the article whose units are listed
  const [units, setUnits] = React.useState<m.Unit[]>([]);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (kinds.includes("box")) m.boxes(tenantId).then(setBoxes).catch(() => setBoxes([]));
    if (kinds.includes("unit")) m.articles(tenantId).then((a) => setArticles(a.filter((x) => x.tracking === "serial" && !x.proposed))).catch(() => setArticles([]));
  }, [tenantId]);   // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setUnits([]);
    if (open) m.article(tenantId, open).then((d) => setUnits(d.units.filter((u) => u.state !== "retired" && u.id !== skip))).catch((e) => setError(String(e)));
  }, [open, tenantId, skip]);

  const pick = async (x: Target) => {
    setError(""); setBusy(true);
    try { await onPick(x); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const scanned = (raw: string) => void pick0(raw);
  const pick0 = async (raw: string) => {
    setError("");
    try {
      const r = await m.resolveCode(raw);
      if (r.status === "foreign") throw new Error(t("sc.foreign", { system: m.SYSTEM_NAMES[r.system] ?? r.system }));
      if ((r.status === "box" || r.status === "unit") && kinds.includes(r.status)) {
        if (r.tenantId !== tenantId && !anyTenant) throw new Error(t("ne.otherOrg"));
        if (r.id === skip) return;   // the camera read the thing's own label again
        const name = r.status === "box" ? (await m.box(r.tenantId, r.id)).box.name
          : await m.unit(r.tenantId, r.id).then((d) => d.unit.name || d.article?.name || d.unit.serial || r.id);
        await pick({ kind: r.status, id: r.id, name, tenantId: r.tenantId });
        return;
      }
      throw new Error(kinds.includes("box") ? t("ne.notPlace") : t("tp.notDevice"));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const words = q.trim().toLowerCase();
  const shownBoxes = boxes.filter((b) => b.id !== skip && (!words || `${b.name} ${b.parentName ?? ""} ${b.location ?? ""} ${t(`bx.kind.${b.kind}`)}`.toLowerCase().includes(words))).slice(0, LIMIT);
  const shownArticles = articles.filter((a) => matchesQuery(a, q, lang)).slice(0, LIMIT);
  const unitName = (u: m.Unit) => u.name || u.serial || u.id;
  const where = (u: m.Unit) => u.boxName ?? u.location ?? "";

  return (
    <div className="mk-target">
      {camera && <CameraScanner auto={auto} onFound={scanned} />}
      <input className="mk-input" type="search" placeholder={t("tp.find")} aria-label={t("tp.find")} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(""); }} autoComplete="off" />
      {kinds.includes("box") && shownBoxes.length > 0 && (
        <ul className="mk-boxlist">
          {shownBoxes.map((b) => (
            <li key={b.id} className="mk-boxlist__row">
              <span><strong>{b.name}</strong> <span className="mk-muted">· {t(`bx.kind.${b.kind}`)}{b.parentName ? ` · ${b.parentName}` : b.location ? ` · ${b.location}` : ""}</span></span>
              <button type="button" className="mk-button mk-button--ghost" disabled={busy} onClick={() => void pick({ kind: "box", id: b.id, name: b.name, tenantId })}>{t("tp.pick")}</button>
            </li>
          ))}
        </ul>
      )}
      {kinds.includes("unit") && (
        <ul className="mk-boxlist">
          {shownArticles.map((a) => (
            <li key={a.id} className="mk-boxlist__row mk-boxlist__row--wrap">
              <button type="button" className="mk-linkbutton" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? "" : a.id)}>
                {open === a.id ? "▾" : "▸"} <strong>{a.name}</strong> <span className="mk-muted">· {a.onHand}</span></button>
              {open === a.id && (
                <ul className="mk-boxlist">
                  {units.length === 0 && <li className="mk-muted">{t("un.which.none")}</li>}
                  {units.map((u) => (
                    <li key={u.id} className="mk-boxlist__row">
                      <span>{unitName(u)}{where(u) && <span className="mk-muted"> · {where(u)}</span>}</span>
                      <button type="button" className="mk-button mk-button--ghost" disabled={busy}
                        onClick={() => void pick({ kind: "unit", id: u.id, name: u.name || a.name, tenantId })}>{t("tp.pick")}</button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {words && !shownBoxes.length && !shownArticles.length && <p className="mk-muted">{t("tp.none")}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}

/** The organisation whose lists are shown; a choice only when the person has several. */
export function useOrg(): [string, React.ReactNode] {
  const { t } = useT();
  const [orgs, setOrgs] = React.useState<m.StockWorkspace[]>([]);
  const [org, setOrg] = React.useState("");
  React.useEffect(() => {
    m.stockWorkspaces().then((ws) => { setOrgs(ws); setOrg((o) => o || ws[0]?.id || ""); }).catch(() => setOrgs([]));
  }, []);
  const choice = orgs.length > 1 ? (
    <select className="mk-select" value={org} onChange={(e) => setOrg(e.target.value)} aria-label={t("home.org")}>
      {orgs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
    </select>
  ) : null;
  return [org, choice];
}
