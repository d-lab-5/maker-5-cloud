import * as React from "react";
import { CopyId } from "../components/CopyId";
import type { HeadFC, PageProps } from "gatsby";
import { Shell } from "../components/Shell";
import { LabelSheet, QueueSheet, type LabelItem, type Layout } from "../components/Labels";
import { Pictures } from "../components/Pictures";
import { Datasheet } from "../components/Datasheet";
import { ArticleConnectors } from "../components/ArticleConnectors";
import { labelItems, type LabelTarget } from "../lib/labels";
import { nextNumber } from "../lib/boxNames";
import { queueCount, useQueue } from "../lib/labelQueue";
import { History } from "../components/History";
import * as m from "../lib/materials";
import type { Article, StockWorkspace } from "../lib/materials";
import { useT } from "../lib/i18n";
import { EditBox } from "../components/BoxCard";
import { IntakeInbox } from "../components/IntakeInbox";
import { listSpaces, type Space } from "../lib/data";
import { catalogue, categoryName, categoryOf, connectorName, inCategory, inLab, labOf, subCategories, topCategories } from "@dlab5/maker-5-core";

/** The organisation's kind of lab (ADR-0034): which categories a new article may take. */
const LabContext = React.createContext<string>("electronics");

/**
 * A workspace's stock (ADR-0008 in maker-5-shared): the catalogue of every
 * article in scope, its internal "marketplace", with what is on hand,
 * reserved by products and free. Tiles of categories lead into it, two
 * levels deep (ADR-0019), and a search counts across all of them. Also
 * Admins add articles, receive stock, count
 * it and print labels; everyone in the workspace reads it. Products take
 * parts in their own Materials view (/w/<id>/materials/).
 *
 *   /materials/?w=<tenant>&a=<article>
 *   /materials/?w=<tenant>&c=controllers/sbc  one category of the catalogue
 *   /materials/?w=<tenant>&tab=boxes          the organisation's boxes (ADR-0011)
 *   /materials/?w=<tenant>&tab=intake         what was scanned at the shelf, to check in (ADR-0022)
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const params = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
const setParams = (p: Record<string, string | undefined>) => {
  const u = params();
  for (const [k, v] of Object.entries(p)) if (v) u.set(k, v); else u.delete(k);
  window.history.replaceState(null, "", `?${u.toString()}`);
};

const MaterialsPage: React.FC<PageProps> = () => {
  const { t, lang } = useT();
  const [workspaces, setWorkspaces] = React.useState<StockWorkspace[] | null>(null);
  const [w, setW] = React.useState("");
  const [list, setList] = React.useState<Article[] | null>(null);
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState(params().get("c") ?? "");
  const [conn, setConn] = React.useState(params().get("conn") ?? "");
  const [onlyProposed, setOnlyProposed] = React.useState(false);
  const [open, setOpen] = React.useState(params().get("a") ?? "");
  const [copied, setCopied] = React.useState("");   // a variant just made: its form opens
  const [adding, setAdding] = React.useState(false);
  const [labels, setLabels] = React.useState<{ items: LabelItem[]; layout: Layout } | null>(null);
  const [blank, setBlank] = React.useState(24);
  const [blankFamily, setBlankFamily] = React.useState<m.Family>("m5");
  const [error, setError] = React.useState<string | null>(null);
  const [queueOpen, setQueueOpen] = React.useState(false);
  type Tab = "stock" | "boxes" | "intake";
  const [tab, setTab] = React.useState<Tab>(() => { const v = params().get("tab"); return v === "boxes" || v === "intake" ? v : "stock"; });

  React.useEffect(() => {
    m.stockWorkspaces().then((ws) => {
      setWorkspaces(ws);
      const want = params().get("w");
      setW(ws.find((x) => x.id === want)?.id ?? ws[0]?.id ?? "");
    }).catch((e) => setError(message(e)));
  }, []);
  const load = React.useCallback(() => {
    if (!w) return;
    m.articles(w).then(setList).catch((e) => setError(message(e)));
  }, [w]);
  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => { if (w) setParams({ w, a: open || undefined, c: cat || undefined, conn: conn || undefined, tab: tab === "stock" ? undefined : tab }); }, [w, open, cat, conn, tab]);

  const ws = workspaces?.find((x) => x.id === w);
  const counts = React.useMemo(() => catalogue(list ?? []), [list]);
  // filtered here, as it is typed: the whole list is loaded once
  const shown = list?.filter((a) => inCategory(a.category, cat) && m.hasConnector(a.connectors, conn) && (!onlyProposed || a.proposed) && m.matchesQuery(a, q, lang));
  const top = cat.split("/")[0];
  const tiles = cat.includes("/") ? [] : cat ? subCategories(cat) : topCategories(ws?.lab ?? "electronics");
  const admin = Boolean(ws?.admin);
  const mintBlank = async () => {
    setError(null);
    try {
      const got = await m.mintCodes(w, blank, blankFamily);
      setLabels({ items: got.map((c) => ({ code: c.code, family: c.family })), layout: blankFamily === "dhc" ? "tag" : "tiny" });
    } catch (e) { setError(message(e)); }
  };

  return (
    <LabContext.Provider value={labOf(ws?.lab)}>
    <Shell active="materials" title={t("mt.title")}>
      <div className="mk-pagehead mk-noprint">
        <h1>{t("mt.title")}</h1>
        {workspaces && workspaces.length > 1 && (
          <select className="mk-select" value={w} onChange={(e) => { setW(e.target.value); setOpen(""); }} aria-label={t("mt.workspace")}>
            {workspaces.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
        {workspaces?.length === 1 && <strong className="mk-orgname">{ws?.name}</strong>}
        {ws && <span className="mk-chip mk-chip--static" title={t("lab.title")}>{t(`lab.${labOf(ws.lab)}`)}</span>}
        <a className="mk-button mk-button--ghost" href="/scan/">{t("nav.scan")}</a>
        {w && <QueueButton onOpen={() => setQueueOpen(true)} />}
      </div>
      {workspaces?.length === 0 && <div className="mk-empty"><p>{t("mt.noworkspace")}</p></div>}
      {w && (
        <nav className="mk-tabs mk-noprint" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "stock"} className={tab === "stock" ? "mk-tab mk-tab--on" : "mk-tab"} onClick={() => setTab("stock")}>{t("bx.tab.stock")}</button>
          <button type="button" role="tab" aria-selected={tab === "boxes"} className={tab === "boxes" ? "mk-tab mk-tab--on" : "mk-tab"} onClick={() => setTab("boxes")}>{t("bx.tab")}</button>
          <button type="button" role="tab" aria-selected={tab === "intake"} className={tab === "intake" ? "mk-tab mk-tab--on" : "mk-tab"} onClick={() => setTab("intake")}>{t("ib.tab")}</button>
        </nav>
      )}
      {w && tab === "intake" && <IntakeInbox key={w} tenantId={w} admin={admin} onLabels={(items, layout) => setLabels({ items, layout })} />}
      {w && tab === "boxes" && <BoxesPanel tenantId={w} admin={admin} onLabels={(items, layout = "box") => setLabels({ items, layout })} />}
      {w && tab === "stock" && (
        <div className="mk-noprint">
          <div className="mk-panel">
            <p className="mk-panel__hint">{t("mt.hint")}</p>
            <div className="mk-toolbar">
              <input className="mk-input" type="search" placeholder={t("mt.search")} value={q}
                onChange={(e) => setQ(e.target.value)} aria-label={t("mt.search")} />
              {admin && <button type="button" className="mk-button" onClick={() => setAdding(true)}>{t("mt.add")}</button>}
              <a className="mk-button mk-button--ghost" href={`/connectors/?w=${w}`}>{t("cn.title")}</a>
            </div>
            {conn && (
              <p><span className="mk-pill">{t("cn.only", { name: connectorName(conn, lang) })}</span>{" "}
                <button type="button" className="mk-linkbutton" onClick={() => setConn("")}>{t("cn.clear")}</button></p>
            )}
            <nav className="mk-crumbs" aria-label={t("mt.category")}>
              <button type="button" className="mk-linkbutton" onClick={() => setCat("")} aria-current={!cat}>{t("mt.allcategories")}</button>
              {top && <> › <button type="button" className="mk-linkbutton" onClick={() => setCat(top)} aria-current={cat === top}>{categoryName(top, lang)}</button></>}
              {cat.includes("/") && <> › <strong>{categoryName(cat, lang)}</strong></>}
            </nav>
            {tiles.length > 0 && (
              <ul className="mk-tiles">
                {tiles.map((c) => (
                  <li key={c.code}>
                    <button type="button" className={`mk-tile${counts[c.code]?.articles ? "" : " mk-tile--empty"}`} onClick={() => setCat(c.code)}>
                      <span className="mk-tile__name">{c.label[lang] ?? c.label.en}</span>
                      <span className="mk-tile__n">{t("mt.tile", { n: counts[c.code]?.articles ?? 0, free: counts[c.code]?.free ?? 0 })}</span>
                      {!cat && <span className="mk-tile__subs">{subCategories(c.code).filter((s) => counts[s.code]?.articles).map((s) => s.label[lang] ?? s.label.en).slice(0, 4).join(" · ")}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {(list?.some((a) => a.proposed) || onlyProposed) && (
              <p className="mk-panel__hint mk-proposed-note">
                {t("mt.proposed.note", { n: list?.filter((a) => a.proposed).length ?? 0 })}{" "}
                <button type="button" className="mk-linkbutton" onClick={() => setOnlyProposed(!onlyProposed)}>
                  {onlyProposed ? t("mt.proposed.all") : t("mt.proposed.show")}</button>
              </p>
            )}
            {adding && <ArticleForm tenantId={w} onDone={(a) => { setAdding(false); if (a) { load(); setOpen(a.id); } }} />}
            <table className="mk-table mk-stock">
              <thead><tr>
                <th>{t("mt.article")}</th><th>{t("mt.brand")}</th><th>{t("mt.category")}</th>
                <th className="mk-num">{t("mt.onhand")}</th><th className="mk-num">{t("mt.reserved")}</th><th className="mk-num">{t("mt.free")}</th>
              </tr></thead>
              <tbody>
                {shown?.map((a) => (<React.Fragment key={a.id}>
                  <tr className={`${a.id === open ? "mk-row--on" : ""}${a.low ? " mk-row--low" : ""}`}
                    onClick={() => setOpen(a.id === open ? "" : a.id)} tabIndex={0}
                    onKeyDown={(e) => { if (e.key === "Enter") setOpen(a.id === open ? "" : a.id); }}>
                    <td><strong>{a.name}</strong>{a.mpn ? <span className="mk-muted"> · {a.mpn}</span> : null}
                      {a.tracking === "serial" && <span className="mk-pill">{t("mt.serial")}</span>}
                      {a.proposed && <span className="mk-pill mk-pill--warn">{t("mt.proposed")}</span>}
                      <br /><CopyId id={a.id} /></td>
                    <td>{m.brandOf(a)}</td>
                    <td>{categoryName(a.category, lang, !cat.includes("/"))}</td>
                    <td className="mk-num">{a.onHand} {a.unit !== "pcs" ? a.unit : ""}</td>
                    <td className="mk-num">{a.reserved}</td>
                    <td className="mk-num">{a.free}{a.low && <span className="mk-pill mk-pill--warn">{t("mt.low")}</span>}</td>
                  </tr>
                  {a.id === open && (
                    // the details open right under the article clicked
                    <tr className="mk-row--detail"><td colSpan={6}>
                      <ArticlePanel key={open} tenantId={w} id={open} admin={admin} onChanged={load} fresh={open === copied}
                        onDuplicated={(id) => { setCopied(id); load(); setOpen(id); }}
                        onDeleted={() => { setOpen(""); load(); }} onClose={() => setOpen("")}
                        onLabels={(items, layout) => setLabels({ items, layout })} />
                    </td></tr>
                  )}
                </React.Fragment>))}
                {shown?.length === 0 && <tr><td colSpan={6} className="mk-muted">{q || cat ? t("mt.nomatch") : t("mt.none")}</td></tr>}
                {!list && !error && <tr><td colSpan={6} className="mk-muted">…</td></tr>}
              </tbody>
            </table>
          </div>
          {/* an article opened from a link or a scan that the filter hides: below the list */}
          {open && !shown?.some((a) => a.id === open) && <ArticlePanel key={open} tenantId={w} id={open} admin={admin} onChanged={load} fresh={open === copied}
                        onDuplicated={(id) => { setCopied(id); load(); setOpen(id); }}
            onDeleted={() => { setOpen(""); load(); }} onClose={() => setOpen("")}
            onLabels={(items, layout) => setLabels({ items, layout })} />}
          {admin && (
            <div className="mk-panel">
              <h2 className="mk-panel__title">{t("mt.blank")}</h2>
              <p className="mk-panel__hint">{t("mt.blank.hint")}</p>
              <form className="mk-toolbar" onSubmit={(e) => { e.preventDefault(); void mintBlank(); }}>
                <input className="mk-input mk-input--num" type="number" min={1} max={240} value={blank}
                  onChange={(e) => setBlank(Number(e.target.value))} aria-label={t("mt.blank.n")} />
                <select className="mk-select" value={blankFamily} onChange={(e) => setBlankFamily(e.target.value as m.Family)} aria-label={t("mt.blank.family")}>
                  <option value="m5">{t("mt.blank.m5")}</option>
                  <option value="dhc">{t("mt.blank.dhc")}</option>
                </select>
                <button type="submit" className="mk-button mk-button--ghost">{t("mt.blank.make")}</button>
              </form>
            </div>
          )}
        </div>
      )}
      {error && <p className="mk-error" role="alert">{error}</p>}
      {labels && <LabelSheet tenantId={w} items={labels.items} layout={labels.layout} onClose={() => setLabels(null)} />}
      {queueOpen && <QueueSheet onClose={() => setQueueOpen(false)} />}
    </Shell>
    </LabContext.Provider>
  );
};

/** The organisation's boxes: find one, make one, print their labels. */
/** The print queue's button: how many labels wait for a sheet. */
function QueueButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useT();
  const n = queueCount(useQueue().jobs);
  return <button type="button" className="mk-button mk-button--ghost" onClick={onOpen}>{t("lq.open", { n })}</button>;
}

function BoxesPanel({ tenantId, admin, onLabels }: { tenantId: string; admin: boolean; onLabels: (items: LabelItem[], layout?: Layout) => void }) {
  const { t } = useT();
  const [list, setList] = React.useState<m.Box[] | null>(null);
  const [spaces, setSpaces] = React.useState<Space[]>([]);
  const [q, setQ] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [batch, setBatch] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(() => { m.boxes(tenantId, q).then(setList).catch((e) => setError(message(e))); }, [tenantId, q]);
  React.useEffect(() => { const id = window.setTimeout(load, q ? 250 : 0); return () => window.clearTimeout(id); }, [load, q]);
  React.useEffect(() => { void listSpaces().then((vs) => setSpaces(vs.filter((v) => v.tenantId === tenantId))); }, [tenantId]);
  const spaceName = (id?: string) => spaces.find((v) => v.id === id)?.name;
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try { await fn(); return true; } catch (e) { setError(message(e)); return false; }
  };
  /** Each chosen box's own code, minting and binding one where a box has none. */
  const print = () => run(async () => {
    const chosen = (list ?? []).filter((b) => picked.has(b.id));
    const items: LabelItem[] = [];
    for (const b of chosen) {
      const d = await m.box(tenantId, b.id);
      let code = d.codes.find((c) => c.kind === "m5")?.value;
      if (!code) {
        code = (await m.mintCodes(tenantId, 1))[0].code;
        await m.bindCode(tenantId, code, "box", b.id);
      }
      items.push({ code, title: b.name, sub: spaceName(b.spaceId) ?? b.location ?? "" });
    }
    onLabels(items);
  });
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };
  return (
    <div className="mk-noprint">
      <div className="mk-panel">
        <p className="mk-panel__hint">{t("bx.hint")}</p>
        <div className="mk-toolbar">
          <input className="mk-input" type="search" placeholder={t("bx.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("bx.search")} />
          <button type="button" className="mk-button" onClick={() => setAdding(!adding)}>{t("bx.new")}</button>
          {admin && <button type="button" className="mk-button mk-button--ghost" onClick={() => setBatch(!batch)}>{t("bx.batch")}</button>}
          {admin && <button type="button" className="mk-button mk-button--ghost" disabled={!picked.size} onClick={() => void print()}>{t("bx.labels", { n: picked.size })}</button>}
        </div>
        {adding && <EditBox tenantId={tenantId} spaces={spaces} run={run} onCancel={() => setAdding(false)}
          onSaved={(b) => { setAdding(false); window.location.assign(m.boxHref(tenantId, b.id)); }} />}
        {batch && <BatchBoxes tenantId={tenantId} boxes={list ?? []} run={run}
          onCancel={() => setBatch(false)}
          onMade={(made, parent, layout) => { setBatch(false); load(); onLabels(made.map((b) => ({ code: b.code, title: b.name, sub: parent ?? "" })), layout); }} />}
        {error && <p className="mk-error" role="alert">{error}</p>}
        <table className="mk-table">
          <thead><tr>
            {admin && <th aria-label={t("bx.pick")} />}
            <th>{t("bx.f.name")}</th><th>{t("bx.where")}</th><th>{t("shell.space")}</th><th className="mk-num">{t("bx.artifacts")}</th>
          </tr></thead>
          <tbody>
            {list?.map((b) => (
              <tr key={b.id}>
                {admin && <td><input type="checkbox" checked={picked.has(b.id)} onChange={() => toggle(b.id)} aria-label={b.name} /></td>}
                <td><a href={m.boxHref(tenantId, b.id)}><strong>{b.name}</strong></a> <span className="mk-muted">· {t(`bx.kind.${b.kind}`)}</span></td>
                <td>{b.parentName ? `${t("bx.inbox")} ${b.parentName}` : b.location ?? "—"}</td>
                <td>{spaceName(b.spaceId) ?? "—"}</td>
                <td className="mk-num">{Number(b.links ?? 0) + Number(b.files ?? 0) || ""}</td>
              </tr>
            ))}
            {list?.length === 0 && <tr><td colSpan={5} className="mk-muted">{q ? t("mt.nomatch") : t("bx.none")}</td></tr>}
            {!list && !error && <tr><td colSpan={5} className="mk-muted">…</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * New boxes with their labels at once: numbered ("Box 01" …, a sheet of 21
 * by default) or named one a line (a wall cabinet, a workbench). Each gets
 * its code now; what is in it and where it sits come later, by scanning.
 */
function BatchBoxes({ tenantId, boxes, run, onMade, onCancel }: {
  tenantId: string; boxes: m.Box[]; run: (fn: () => Promise<unknown>) => Promise<boolean>;
  onMade: (made: Array<{ code: string; name: string }>, parent: string | undefined, layout: Layout) => void; onCancel: () => void;
}) {
  const { t } = useT();
  const [named, setNamed] = React.useState(false);
  const [n, setN] = React.useState(21);
  const [prefix, setPrefix] = React.useState(() => t("bx.batch.prefix"));
  const [names, setNames] = React.useState("");
  const [kind, setKind] = React.useState<m.Box["kind"]>("box");
  const [parentId, setParentId] = React.useState("");
  const [start, setStart] = React.useState("");          // empty: after the highest number taken
  const [layout, setLayout] = React.useState<Layout>("box");
  const [busy, setBusy] = React.useState(false);
  const next = nextNumber(prefix || t("bx.batch.prefix"), boxes.map((b) => b.name));
  const make = async () => {
    setBusy(true);
    let made: Array<{ code: string; name: string }> = [];
    const ok = await run(async () => {
      made = await m.makeBoxes(tenantId, {
        ...(named ? { names: names.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) }
          : { n, prefix: prefix.trim() || undefined, start: Number(start) || next }),
        kind, parentId: parentId || undefined,
      });
    });
    setBusy(false);
    if (ok) onMade(made, boxes.find((b) => b.id === parentId)?.name, layout);
  };
  return (
    <form className="mk-form mk-batchboxes" onSubmit={(e) => { e.preventDefault(); void make(); }}>
      <p className="mk-panel__hint">{t("bx.batch.hint")}</p>
      <div className="mk-seg" role="radiogroup" aria-label={t("bx.batch")}>
        <button type="button" role="radio" aria-checked={!named} className={!named ? "mk-seg__option mk-seg__option--on" : "mk-seg__option"} onClick={() => setNamed(false)}>{t("bx.batch.numbered")}</button>
        <button type="button" role="radio" aria-checked={named} className={named ? "mk-seg__option mk-seg__option--on" : "mk-seg__option"} onClick={() => { setNamed(true); if (kind === "box") setKind("cabinet"); }}>{t("bx.batch.named")}</button>
      </div>
      {named ? (
        <label className="mk-field">{t("bx.batch.names")}
          <textarea className="mk-input" rows={4} value={names} onChange={(e) => setNames(e.target.value)} placeholder={t("bx.batch.namesEg")} /></label>
      ) : (
        <>
        <div className="mk-toolbar">
          <label className="mk-field">{t("bx.batch.n")}
            <input className="mk-input mk-input--num" type="number" min={1} max={48} value={n} onChange={(e) => setN(Number(e.target.value))} /></label>
          <label className="mk-field">{t("bx.batch.prefixLabel")}
            <input className="mk-input" maxLength={60} value={prefix} onChange={(e) => setPrefix(e.target.value)} /></label>
          <label className="mk-field">{t("bx.batch.start")}
            <input className="mk-input mk-input--num" type="number" min={1} max={9999} value={start} placeholder={String(next).padStart(2, "0")}
              onChange={(e) => setStart(e.target.value)} /></label>
        </div>
        <p className="mk-muted">{t("bx.batch.names.preview", {
          first: `${(prefix || t("bx.batch.prefix")).trim()} ${String(Number(start) || next).padStart(2, "0")}`,
          last: `${(prefix || t("bx.batch.prefix")).trim()} ${String((Number(start) || next) + Math.max(0, n - 1)).padStart(2, "0")}` })}</p>
        </>
      )}
      <div className="mk-toolbar">
        <label className="mk-field">{t("bx.f.kind")}
          <select className="mk-select" value={kind} onChange={(e) => setKind(e.target.value as m.Box["kind"])}>
            {m.BOX_KINDS.map((k) => <option key={k} value={k}>{t(`bx.kind.${k}`)}</option>)}
          </select></label>
        <label className="mk-field">{t("bx.batch.label")}
          <select className="mk-select" value={layout} onChange={(e) => setLayout(e.target.value as Layout)}>
            <option value="box">{t("lb.box")}</option>
            <option value="smallbox">{t("lb.smallbox")}</option>
          </select></label>
        <label className="mk-field">{t("bx.batch.inside")}
          <select className="mk-select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">{t("bx.batch.top")}</option>
            {boxes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
      </div>
      <button type="submit" className="mk-button" disabled={busy || (named ? !names.trim() : !(n >= 1 && n <= 48))}>
        {t("bx.batch.make", { n: named ? names.split(/\n/).filter((x) => x.trim()).length : n })}</button>{" "}
      <button type="button" className="mk-button mk-button--ghost" onClick={onCancel}>{t("mt.cancel")}</button>
    </form>
  );
}

/** The brand names already used, makers' and distributors', to pick from; a new one is typed freely. */
function useBrands(tenantId: string) {
  const [names, setNames] = React.useState<string[]>([]);
  React.useEffect(() => {
    let live = true;
    m.articles(tenantId).then((list) => {
      const all = list.flatMap((a) => [a.manufacturer, a.distributor]).map((x) => x?.trim()).filter((x): x is string => Boolean(x));
      if (live) setNames([...new Set(all)].sort((x, y) => x.localeCompare(y)));
    }, () => undefined);
    return () => { live = false; };
  }, [tenantId]);
  return names;
}

function ArticleForm({ tenantId, article, onDone }: { tenantId: string; article?: Article; onDone: (a: Article | null) => void }) {
  const { t, lang } = useT();
  const lab = React.useContext(LabContext);
  const [f, setF] = React.useState<Partial<Article>>(article ? { ...article, category: categoryOf(article.category) }
    : { category: lab === "general" ? "mechanical" : "components", tracking: "bulk", unit: "pcs" });
  const fTop = (f.category ?? "other").split("/")[0];
  const listId = React.useId();
  const brands = useBrands(tenantId);
  const [error, setError] = React.useState<string | null>(null);
  const set = (k: keyof Article) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setError(null);
    try { onDone(await m.saveArticle(tenantId, { ...f, minStock: f.minStock === undefined || (f.minStock as unknown) === "" ? undefined : Number(f.minStock) })); }
    catch (e) { setError(message(e)); }
  };
  return (
    <form className="mk-form mk-articleform" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input className="mk-input" required placeholder={t("mt.f.name")} value={f.name ?? ""} onChange={set("name")} aria-label={t("mt.f.name")} />
      <select className="mk-select" value={fTop} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label={t("mt.category")}>
        {topCategories(lab).filter((c) => c.code === fTop || inLab(c.code, lab)).map((c) => <option key={c.code} value={c.code}>{c.label[lang] ?? c.label.en}</option>)}
      </select>
      {subCategories(fTop).length > 0 && (
        <select className="mk-select" value={f.category} onChange={set("category")} aria-label={t("mt.subcategory")}>
          <option value={fTop}>{t("mt.subcategory.any")}</option>
          {subCategories(fTop).map((c) => <option key={c.code} value={c.code}>{c.label[lang] ?? c.label.en}</option>)}
        </select>
      )}
      <select className="mk-select" value={f.tracking} onChange={set("tracking")} aria-label={t("mt.f.tracking")}
        disabled={Boolean(article && article.onHand > 0)}>
        <option value="bulk">{t("mt.f.bulk")}</option>
        <option value="serial">{t("mt.f.serial")}</option>
      </select>
      {f.tracking === "bulk" && (
        <select className="mk-select" value={f.unit} onChange={set("unit")} aria-label={t("mt.f.unit")}>
          {m.UNITS_OF.map((u) => <option key={u} value={u}>{t(`unit.${u}`)}</option>)}
        </select>
      )}
      <input className="mk-input" placeholder={t("mt.f.manufacturer")} value={f.manufacturer ?? ""} onChange={set("manufacturer")}
        list={listId} aria-label={t("mt.f.manufacturer")} maxLength={80} />
      <input className="mk-input" placeholder={t("mt.f.distributor")} value={f.distributor ?? ""} onChange={set("distributor")}
        list={listId} aria-label={t("mt.f.distributor")} maxLength={80} />
      <datalist id={listId}>{brands.map((b) => <option key={b} value={b} />)}</datalist>
      <input className="mk-input" placeholder={t("mt.f.mpn")} value={f.mpn ?? ""} onChange={set("mpn")} />
      <input className="mk-input" placeholder={t("mt.f.location")} value={f.location ?? ""} onChange={set("location")} />
      <input className="mk-input mk-input--num" type="number" min={0} placeholder={t("mt.f.min")} value={f.minStock ?? ""} onChange={set("minStock")} aria-label={t("mt.f.min")} />
      <input className="mk-input" type="url" placeholder={t("mt.f.datasheet")} value={f.datasheet ?? ""} onChange={set("datasheet")} />
      <textarea className="mk-input" placeholder={t("mt.f.note")} value={f.note ?? ""} onChange={set("note")} rows={2} />
      <label className="mk-check" data-help={t("mt.sync.help")}>
        <input type="checkbox" checked={Boolean(f.sync)} onChange={(e) => setF({ ...f, sync: e.target.checked })} /> {t("mt.f.sync")}
      </label>
      <span>
        <button type="submit" className="mk-button">{t("mt.save")}</button>{" "}
        <button type="button" className="mk-button mk-button--ghost" onClick={() => onDone(null)}>{t("mt.cancel")}</button>
      </span>
      {error && <p className="mk-error" role="alert">{error}</p>}
    </form>
  );
}

function ArticlePanel({ tenantId, id, admin, onChanged, onDeleted, onClose, onLabels, onDuplicated, fresh = false }: {
  tenantId: string; id: string; admin: boolean; onChanged: () => void; onDeleted: () => void; onClose: () => void;
  onLabels: (items: LabelItem[], layout: Layout) => void;
  /** A variant was made from this article: open it. */
  onDuplicated?: (id: string) => void;
  /** Just made as a variant: its form opens, with what to change. */
  fresh?: boolean;
}) {
  const { t, lang } = useT();
  const [d, setD] = React.useState<Awaited<ReturnType<typeof m.article>> | null>(null);
  const [editing, setEditing] = React.useState(fresh);
  const [qty, setQty] = React.useState(1);
  const [serials, setSerials] = React.useState("");
  const [count, setCount] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState<string | null>(null);
  // the units whose labels to print: the ones just received, or as ticked
  const [pick, setPick] = React.useState<Set<string>>(new Set());
  const load = React.useCallback(() => { m.article(tenantId, id).then(setD).catch((e) => setError(message(e))); }, [tenantId, id]);
  React.useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null); setOk(null);
    try { await fn(); setOk(done); load(); onChanged(); } catch (e) { setError(message(e)); }
  };
  if (!d) return <div className="mk-panel"><p className="mk-muted">{error ?? "…"}</p></div>;
  const a = d.article;

  /** Labels for the units (or the article), minting and binding a code where one is missing. */
  // a lone unit needs no ticking: it is the one to label
  const active = d.units.filter((u) => u.state !== "retired");
  const chosen = pick.size ? pick : active.length === 1 ? new Set([active[0].id]) : pick;
  const labelsFor = async (layout: Layout) => {
    setError(null);
    try {
      const targets: LabelTarget[] = a.tracking === "serial"
        ? active.filter((u) => chosen.has(u.id)).map((u) => ({ kind: "unit" as const, id: u.id, title: a.name, sub: u.serial }))
        : [{ kind: "article" as const, id: a.id, title: a.name, sub: [a.manufacturer, a.mpn].filter(Boolean).join(" ") }];
      onLabels(await labelItems(tenantId, targets), layout);
      load();
    } catch (e) { setError(message(e)); }
  };

  return (
    <div className="mk-panel">
      <h2 className="mk-panel__title">{a.name}{" "}
        {admin && <button type="button" className="mk-linkbutton" onClick={() => setEditing(!editing)}>{t("mt.edit")}</button>}{" "}
        {admin && onDuplicated && !a.proposed && <button type="button" className="mk-linkbutton" title={t("mt.dup.title")}
          onClick={() => void run(async () => { const x = await m.duplicateArticle(tenantId, a.id); onDuplicated(x.id); }, t("mt.dup.done"))}>{t("mt.dup")}</button>}{" "}
        <button type="button" className="mk-linkbutton mk-panel__close" onClick={onClose} aria-label={t("nav.close")}>✕ {t("nav.close")}</button></h2>
      {editing && fresh && <p className="mk-panel__hint">{t("mt.dup.hint")}</p>}
      {editing && <ArticleForm tenantId={tenantId} article={a} onDone={(x) => { setEditing(false); if (x) { load(); onChanged(); } }} />}
      {editing && !a.proposed && (
        <p className="mk-panel__hint">
          <button type="button" className="mk-linkbutton mk-danger" onClick={() => {
            const units = d.units.length;
            if (!window.confirm(t("mt.delete.ask", { name: a.name, n: a.tracking === "serial" ? units : a.onHand }))) return;
            setError(null);
            m.deleteArticle(tenantId, a.id).then(() => onDeleted(), (e) => setError(message(e)));
          }}>{t("mt.delete")}</button>
        </p>
      )}
      {(() => {
        // the article's pictures first, then its units' own: shown where there are any
        const pics = [...(d.pictures ?? []), ...Object.values(d.unitPictures ?? {}).flat()];
        return pics.length > 0 && (
          <div className="mk-pics__strip">
            {pics.map((p) => <a key={p.id} href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={t("pic.alt")} loading="lazy" /></a>)}
          </div>
        );
      })()}
      <dl className="mk-stats">
        <div className="mk-stat"><dt>{a.onHand}</dt><dd>{t("mt.onhand")}</dd></div>
        <div className="mk-stat"><dt>{a.reserved}</dt><dd>{t("mt.reserved")}</dd></div>
        <div className="mk-stat"><dt>{a.free}</dt><dd>{t("mt.free")}</dd></div>
        {a.minStock !== undefined && <div className="mk-stat"><dt>{a.minStock}</dt><dd>{t("mt.f.min")}</dd></div>}
      </dl>
      <p className="mk-panel__hint">
        {[categoryName(a.category, lang, true), a.manufacturer, a.distributor && `${t("mt.f.distributor")}: ${a.distributor}`, a.mpn, a.location && `${t("mt.f.location")}: ${a.location}`].filter(Boolean).join(" · ")}
        {a.datasheet && <> · <a href={a.datasheet} target="_blank" rel="noreferrer">{t("mt.f.datasheet")}</a></>}
        {(a.supplierRefs ?? []).map((r) => { const l = m.shopLink(r); return <React.Fragment key={r}> · {l.href
          ? <a href={l.href} target="_blank" rel="noreferrer">{l.label}</a> : l.label}</React.Fragment>; })}
      </p>
      {a.sync && (
        <p className="mk-panel__hint" data-help={t("mt.sync.help")}>
          ⇄ {t("mt.sync.badge")}
          {a.twin?.url && <> · <a href={a.twin.url} target="_blank" rel="noreferrer">{t("mt.sync.open")}</a></>}
        </p>
      )}
      {a.note && <p className="mk-panel__hint">{a.note}</p>}
      {(a.files ?? []).some((f) => f.kind !== "datasheet") && (
        <div className="mk-docs">
          <h3 className="mk-docs__title">{t("mt.docs")}</h3>
          <ul className="mk-docs__list">
            {(a.files ?? []).filter((f) => f.kind !== "datasheet").map((f) => (
              <li key={f.id}>
                <button type="button" className="mk-linkbutton" onClick={() => void m.articleFileUrl(tenantId, a.id, f.id)
                  .then((x) => window.location.assign(x.url), (e) => setError(message(e)))}>{f.name}</button>
                <span className="mk-muted"> · {t(`bx.link.${f.kind}`)}{f.source ? ` · ${f.source}` : ""} · {f.at.slice(0, 10)}</span>{" "}
                <button type="button" className="mk-linkbutton" aria-label={t("mt.docs.remove", { name: f.name })}
                  onClick={() => { if (window.confirm(t("mt.docs.removeAsk", { name: f.name }))) void run(() => m.articleFileRemove(tenantId, a.id, f.id), t("mt.docs.removed")); }}>
                  {t("mt.docs.removeShort")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {a.proposed && (
        <div className="mk-take">
          <p><strong>{t("mt.proposed")}</strong> · {t("mt.proposed.by", { by: a.proposed.by, at: a.proposed.at.slice(0, 10) })}</p>
          {admin ? (
            <div className="mk-toolbar">
              <button type="button" className="mk-button" onClick={() => void run(() => m.acceptArticle(tenantId, a.id), t("mt.proposed.accepted"))}>{t("mt.proposed.accept")}</button>
              <button type="button" className="mk-button mk-button--ghost" onClick={() => void run(() => m.dropProposed(tenantId, a.id), t("mt.proposed.dropped"))}>{t("mt.proposed.drop")}</button>
            </div>
          ) : <p className="mk-muted">{t("mt.proposed.adminonly")}</p>}
          {error && <p className="mk-error" role="alert">{error}</p>}
        </div>
      )}
      <p className="mk-panel__hint">{t("mt.id")}: <CopyId id={a.id} /></p>
      {d.codes.length > 0 && (
        <p className="mk-panel__hint">{t("mt.codes")}: {d.codes.map((c) => <code key={c.pk} className="mk-id">{c.kind === "m5" ? c.value : `${c.kind}:${c.value}`}</code>)}</p>
      )}

      {admin && !a.proposed && (
        <div className="mk-toolbar">
          {a.tracking === "bulk" ? (
            <>
              <form className="mk-toolbar" onSubmit={(e) => { e.preventDefault(); void run(() => m.receive(tenantId, a.id, { qty }), t("mt.received", { n: qty })); }}>
                <input className="mk-input mk-input--num" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label={t("mt.receive.n")} />
                <button type="submit" className="mk-button">{t("mt.receive")}</button>
              </form>
              <form className="mk-toolbar" onSubmit={(e) => { e.preventDefault(); void run(() => m.adjust(tenantId, a.id, Number(count)), t("mt.counted")); }}>
                <input className="mk-input mk-input--num" type="number" min={0} placeholder={String(a.onHand)} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("mt.count.n")} />
                <button type="submit" className="mk-button mk-button--ghost" disabled={count === ""}>{t("mt.count")}</button>
              </form>
            </>
          ) : (
            <form className="mk-toolbar" onSubmit={(e) => {
              e.preventDefault();
              const lines = serials.split("\n").map((s) => s.trim()).filter(Boolean);
              const units = lines.length ? lines.map((serial) => ({ serial })) : undefined;
              void run(async () => {
                const r = await m.receive(tenantId, a.id, units ? { units } : { qty });
                setPick(new Set(r.units.map((u) => u.id)));   // the labels to print are the new ones
              }, t("mt.received", { n: units?.length ?? qty })).then(() => setSerials(""));
            }}>
              <textarea className="mk-input" rows={2} placeholder={t("mt.serials")} value={serials} onChange={(e) => setSerials(e.target.value)} aria-label={t("mt.serials")} />
              {!serials.trim() && <input className="mk-input mk-input--num" type="number" min={1} max={40} value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label={t("mt.receive.n")} />}
              <button type="submit" className="mk-button">{t("mt.receive")}</button>
            </form>
          )}
          {a.tracking === "serial" ? (
            // the same code twice if wanted: on the device, and on its package
            <>
              <span className="mk-muted">{chosen.size ? t("mt.lb.picked", { n: chosen.size }) : t(active.length ? "mt.lb.tick" : "mt.lb.none")}</span>
              <button type="button" className="mk-button mk-button--ghost" disabled={!chosen.size} onClick={() => void labelsFor("smallbox")}>{t("mt.lb.small")}</button>
              <button type="button" className="mk-button mk-button--ghost" disabled={!chosen.size} onClick={() => void labelsFor("article")}>{t("mt.lb.large")}</button>
              <button type="button" className="mk-button mk-button--ghost" disabled={!chosen.size} onClick={() => void labelsFor("box")}>{t("mt.lb.package")}</button>
              <button type="button" className="mk-button mk-button--ghost" disabled={!chosen.size} onClick={() => void labelsFor("cable")}>{t("mt.lb.cable")}</button>
            </>
          ) : (
            <>
              <button type="button" className="mk-button mk-button--ghost" onClick={() => void labelsFor("article")}>{t("mt.labels")}</button>
              {(a.category ?? "").startsWith("cables") && <button type="button" className="mk-button mk-button--ghost" onClick={() => void labelsFor("cable")}>{t("mt.lb.cable")}</button>}
            </>
          )}
        </div>
      )}
      {ok && <p className="mk-ok" role="status">{ok}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}

      {a.tracking === "serial" && (
        <>
          <h3 className="mk-panel__sub">{t("mt.units", { n: d.units.length })}</h3>
          <table className="mk-table">
            <thead><tr>
              {admin && <th><input type="checkbox" aria-label={t("mt.lb.all")}
                checked={pick.size > 0 && d.units.filter((u) => u.state !== "retired").every((u) => pick.has(u.id))}
                onChange={(e) => setPick(e.target.checked ? new Set(d.units.filter((u) => u.state !== "retired").map((u) => u.id)) : new Set())} /></th>}
              <th>{t("un.serial")}</th><th>{t("un.state")}</th><th>{t("mt.f.location")}</th><th>{t("un.firmware")}</th></tr></thead>
            <tbody>
              {d.units.map((u) => (
                <tr key={u.id}>
                  {admin && <td>{u.state !== "retired" && <input type="checkbox" aria-label={t("mt.lb.one", { name: u.serial || u.id })}
                    checked={pick.has(u.id)} onChange={() => setPick((p) => { const n = new Set(p); if (n.has(u.id)) n.delete(u.id); else n.add(u.id); return n; })} />}</td>}
                  <td>{d.unitPictures?.[u.id]?.[0] && <img className="mk-thumb" src={d.unitPictures[u.id][0].url} alt="" loading="lazy" />}
                    <a href={m.unitHref(tenantId, u.id)}>{u.serial || u.id}</a>{u.parentId && <span className="mk-muted"> · {t("un.inside")}</span>}</td>
                  <td>{t(`state.${u.state}`)}</td>
                  <td>{u.place ?? u.location ?? "—"}</td>
                  <td>{u.firmware ? `${u.firmware.name} ${u.firmware.version}` : "—"}</td>
                </tr>
              ))}
              {d.units.length === 0 && <tr><td colSpan={admin ? 5 : 4} className="mk-muted">{t("mt.nounits")}</td></tr>}
            </tbody>
          </table>
        </>
      )}
      {d.allocations.some((x) => x.reserved || x.consumed) && (
        <>
          <h3 className="mk-panel__sub">{t("mt.byproduct")}</h3>
          <ul className="mk-list">
            {d.allocations.filter((x) => x.reserved || x.consumed).map((x) => (
              <li key={x.spaceId}><a href={`/w/${x.spaceId}/materials/`}>{x.spaceId}</a>: {t("mt.alloc", { r: x.reserved, c: x.consumed })}</li>
            ))}
          </ul>
        </>
      )}
      <ArticleConnectors tenantId={tenantId} articleId={a.id} connectors={a.connectors} admin={admin} />
      <Datasheet tenantId={tenantId} articleId={a.id} name={a.name} admin={admin} sheet={d.sheet ?? null} proposed={d.sheetProposed ?? null}
        md={a.sheetMd} files={a.files} category={a.category} connectors={a.connectors} onChanged={() => { load(); onChanged(); }} />
      <Pictures tenantId={tenantId} ownerId={a.id} pictures={d.pictures ?? []} onChanged={load} />
      <History movements={d.movements} />
    </div>
  );
}


export default MaterialsPage;
export const Head: HeadFC = () => <title>Materials · maker5.cloud</title>;
