import * as React from "react";
import type { HeadFC, PageProps } from "gatsby";
import { Shell } from "../components/Shell";
import { CameraScanner, hasNfc, writeTag } from "../components/Scanner";
import { TargetPicker, type Target } from "../components/TargetPicker";
import { History } from "../components/History";
import { BoxCard } from "../components/BoxCard";
import { BindCard } from "../components/BindCard";
import { UnitPicker } from "../components/UnitPicker";
import { Back } from "../components/Back";
import { Pictures } from "../components/Pictures";
import { LabelSheet, type LabelItem, type Layout } from "../components/Labels";
import * as m from "../lib/materials";
import { listSpaces, type Space } from "../lib/data";
import { useT } from "../lib/i18n";
import { categoryName } from "@dlab5/maker-5-core";

/**
 * The card a code opens (ADR-0009 in maker-5-shared): a label's QR, an NFC
 * tag, or a code typed on /scan/. Phone first. It shows what the code points
 * at, and the steps one does on the bench: move it, put it into another unit,
 * note the firmware written to it, take it for a product or give it back.
 *
 *   /t/K7Q2M9  /T/K7Q2M9  /t/?c=<any code>     resolve a code
 *   /t/?w=<workspace>&u=<unit>                 a unit, from the stock page
 *   /t/?w=<organisation>&x=<box>               a box (ADR-0011)
 *
 * A blank code of ours, or a code nobody knows yet (an EAN on a box, a
 * manufacturer's QR), is offered to be bound to an article or a unit.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function codeFromLocation(pathname: string, search: string): { code?: string; w?: string; u?: string; x?: string } {
  const p = new URLSearchParams(search);
  const path = /^\/t\/([^/]+)\/?$/i.exec(pathname);
  return { code: p.get("c") ?? (path ? decodeURIComponent(path[1]) : undefined), w: p.get("w") ?? undefined, u: p.get("u") ?? undefined, x: p.get("x") ?? undefined };
}

const CardPage: React.FC<PageProps> = ({ location }) => {
  const { t } = useT();
  const [where, setWhere] = React.useState<{ code?: string; w?: string; u?: string; x?: string }>({});
  const [resolved, setResolved] = React.useState<m.Resolved | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    const got = codeFromLocation(location.pathname, location.search);
    setWhere(got);
    if (got.code) m.resolveCode(got.code).then(setResolved).catch((e) => setError(message(e)));
  }, [location.pathname, location.search]);

  const unitRef = where.w && where.u ? { tenantId: where.w, id: where.u }
    : resolved?.status === "unit" ? { tenantId: resolved.tenantId, id: resolved.id } : null;

  const boxRef = where.w && where.x ? { tenantId: where.w, id: where.x }
    : resolved?.status === "box" ? { tenantId: resolved.tenantId, id: resolved.id } : null;

  return (
    <Shell active="scan" title={t("un.title")}>
      {error && <div className="mk-empty"><p className="mk-error" role="alert">{error}</p><p><a href="/scan/">{t("un.scanagain")}</a></p></div>}
      {!error && !unitRef && !boxRef && !resolved && <p className="mk-muted">…</p>}
      {boxRef && <BoxCard tenantId={boxRef.tenantId} id={boxRef.id} />}
      {unitRef && <UnitCard tenantId={unitRef.tenantId} id={unitRef.id} />}
      {resolved?.status === "article" && <ArticleCard tenantId={resolved.tenantId} id={resolved.id} serial={resolved.code.serial} />}
      {(resolved?.status === "blank" || resolved?.status === "unknown") && (
        <BindCard raw={where.code ?? ""} resolved={resolved} />
      )}
      {resolved?.status === "foreign" && (
        <p className="mk-card" role="status">{t("sc.foreign", { system: m.SYSTEM_NAMES[resolved.system] ?? resolved.system })}</p>
      )}
    </Shell>
  );
};

function ArticleCard({ tenantId, id, serial }: { tenantId: string; id: string; serial?: string }) {
  const { t, lang } = useT();
  const [d, setD] = React.useState<Awaited<ReturnType<typeof m.article>> | null>(null);
  const [admin, setAdmin] = React.useState(false);
  React.useEffect(() => { void m.article(tenantId, id).then(setD); }, [tenantId, id]);
  React.useEffect(() => { void m.stockWorkspaces().then((ws) => setAdmin(Boolean(ws.find((w) => w.id === tenantId)?.admin))); }, [tenantId]);
  if (!d) return <p className="mk-muted">…</p>;
  const a = d.article;
  return (
    <div className="mk-card">
      <Back parent={`/materials/?w=${encodeURIComponent(tenantId)}&a=${a.id}`} label={t("nav.toStock")} />
      <p className="mk-muted">{categoryName(a.category, lang, true)}{a.manufacturer ? ` · ${a.manufacturer}` : ""}{a.mpn ? ` ${a.mpn}` : ""}</p>
      <h1>{a.name}</h1>
      <dl className="mk-stats">
        <div className="mk-stat"><dt>{a.free}</dt><dd>{t("mt.free")}</dd></div>
        <div className="mk-stat"><dt>{a.reserved}</dt><dd>{t("mt.reserved")}</dd></div>
        <div className="mk-stat"><dt>{a.onHand}</dt><dd>{t("mt.onhand")}</dd></div>
      </dl>
      {a.location && <p>{t("mt.f.location")}: <strong>{a.location}</strong></p>}
      {d.boxes.length > 0 && <p>{t("bx.inboxes")}: {d.boxes.map((x) => (
        <a key={x.boxId} href={m.boxHref(tenantId, x.boxId)} className="mk-chip">{x.name ?? x.boxId} · {x.qty}</a>
      ))}</p>}
      {a.tracking === "serial" ? (
        // a product's barcode names the article; which unit is in the hand?
        <UnitPicker tenantId={tenantId} articleId={a.id} serial={serial} admin={admin} action={t("un.open")}
          onPick={(u) => window.location.assign(m.unitHref(tenantId, u.id))} />
      ) : <TakeForProduct tenantId={tenantId} article={a} />}
      <p><a href={`/materials/?w=${tenantId}&a=${a.id}`}>{t("un.instock")}</a></p>
    </div>
  );
}

function UnitCard({ tenantId, id }: { tenantId: string; id: string }) {
  const { t, date, lang } = useT();
  const [d, setD] = React.useState<Awaited<ReturnType<typeof m.unit>> | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<"" | "move" | "install" | "link" | "flash" | "alias" | "edit">("");
  const [rel, setRel] = React.useState<m.LinkRel>("powers");
  const [admin, setAdmin] = React.useState(false);
  const [labels, setLabels] = React.useState<{ items: LabelItem[]; layout: Layout } | null>(null);
  React.useEffect(() => { void m.stockWorkspaces().then((ws) => setAdmin(Boolean(ws.find((w) => w.id === tenantId)?.admin))); }, [tenantId]);
  const [v1, setV1] = React.useState("");
  const [v2, setV2] = React.useState("");
  const load = React.useCallback(() => { m.unit(tenantId, id).then(setD).catch((e) => setError(message(e))); }, [tenantId, id]);
  React.useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null); setOk(null);
    try { await fn(); setOk(done); setForm(""); setV1(""); setV2(""); load(); } catch (e) { setError(message(e)); }
  };
  if (!d) return <p className="mk-muted">{error ?? "…"}</p>;
  const u = d.unit;
  const own = d.codes.find((c) => c.kind === "m5")?.value;

  /** This unit's label in one size; its code is minted and bound the first time. */
  const label = async (layout: Layout) => {
    setError(null);
    try {
      let code = own;
      if (!code) {
        code = (await m.mintCodes(tenantId, 1, d.article?.family === "dhc" ? "dhc" : "m5"))[0].code;
        await m.bindCode(tenantId, code, "unit", id);
        load();
      }
      setLabels({ items: [{ code, title: u.name || d.article?.name, sub: u.serial, family: d.article?.family === "dhc" ? "dhc" : "m5" }], layout });
    } catch (e) { setError(message(e)); }
  };

  /** Move: into a box (checked in there) or into a unit (installed), scanned or picked. */
  const moveTo = (x: Target) => (x.kind === "box" ? m.checkIn(tenantId, x.id, { unitId: id }) : m.changeUnit(tenantId, id, { parentId: x.id }));

  return (
    <div className="mk-card">
      <Back parent={`/materials/?w=${encodeURIComponent(tenantId)}&a=${u.articleId}`} label={d.article?.name ?? t("nav.back")} />
      {labels && <LabelSheet tenantId={tenantId} items={labels.items} layout={labels.layout} onClose={() => setLabels(null)} />}
      <p className="mk-muted">{d.article ? `${categoryName(d.article.category, lang, true)} · ` : ""}{own ? <code className="mk-id">{own}</code> : null}</p>
      <h1>{u.name || d.article?.name || u.articleId}</h1>
      {u.name && d.article && <p className="mk-muted">{d.article.name}</p>}
      {u.serial && <p>{t("un.serial")}: <strong>{u.serial}</strong></p>}
      <dl className="mk-facts">
        <dt>{t("un.state")}</dt><dd>{t(`state.${u.state}`)}{d.space ? <> · <a href={`/w/${d.space.id}/materials/`}>{d.space.name}</a></> : null}</dd>
        <dt>{t("mt.f.location")}</dt><dd>{d.path?.length ? (
          // where it is through what it sits in (ADR-0027): the PC, its box, the drawer, the cabinet
          d.path.map((x, i) => <React.Fragment key={x.id}>{i > 0 && " · "}
            <a href={x.kind === "unit" ? m.unitHref(tenantId, x.id) : m.boxHref(tenantId, x.id)}>{x.name}</a></React.Fragment>)
        ) : d.box ? <>{t("bx.inbox")} <a href={m.boxHref(tenantId, d.box.id)}>{d.box.name}</a></>
          : u.holder ? t("bx.with", { name: u.holder.by }) : u.location ?? "—"}</dd>
        <dt>{t("un.inside")}</dt><dd>{d.parent ? <a href={m.unitHref(tenantId, d.parent.id)}>{d.parent.articleName ?? d.parent.id}{d.parent.serial ? ` · ${d.parent.serial}` : ""}</a> : "—"}</dd>
        <dt>{t("un.holds")}</dt><dd>{d.children.length ? d.children.map((c) => (
          <a key={c.id} href={m.unitHref(tenantId, c.id)} className="mk-chip">{c.articleName ?? c.id}{c.firmware ? ` · ${c.firmware.name} ${c.firmware.version}` : ""}</a>
        )) : "—"}</dd>
        {(d.links?.length || d.linkedBy?.length) ? <>
          <dt>{t("lk.links")}</dt><dd>
            {(d.links ?? []).map((l) => <a key={`t${l.rel}${l.to.id}`} href={m.unitHref(tenantId, l.to.id)} className="mk-chip">{t(`lk.rel.${l.rel}`)} {l.to.name ?? l.to.id}</a>)}
            {(d.linkedBy ?? []).map((l) => <a key={`f${l.rel}${l.from.id}`} href={m.unitHref(tenantId, l.from.id)} className="mk-chip">{t(`lk.by.${l.rel}`)} {l.from.name ?? l.from.id}</a>)}
          </dd></> : null}
        <dt>{t("un.firmware")}</dt><dd>{u.firmware ? <>{u.firmware.name} <strong>{u.firmware.version}</strong> <span className="mk-muted">· {date(u.firmware.at, true)} · {u.firmware.by}</span></> : "—"}</dd>
      </dl>

      {u.state !== "retired" && (
        <div className="mk-actions">
          <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm(form === "move" ? "" : "move")}>{t("un.move")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm(form === "install" ? "" : "install")}>{u.parentId ? t("un.takeout") : t("un.install")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm(form === "link" ? "" : "link")}>{t("sc.link")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm(form === "flash" ? "" : "flash")}>{t("un.flash")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm(form === "alias" ? "" : "alias")}>{t("un.alias")}</button>
          {admin && <button type="button" className="mk-button mk-button--ghost" onClick={() => {
            setV1(u.serial ?? ""); setV2(u.name ?? ""); setForm(form === "edit" ? "" : "edit");
          }}>{t("mt.edit")}</button>}
          {admin && <button type="button" className="mk-button mk-button--ghost mk-button--danger" onClick={() => {
            const what = [u.name || d.article?.name, u.serial].filter(Boolean).join(" · ");
            if (!window.confirm(t("un.delete.ask", { name: what || u.id }))) return;
            void run(async () => {
              await m.deleteUnit(tenantId, id);
              window.location.assign(`/materials/?w=${encodeURIComponent(tenantId)}&a=${u.articleId}`);
            }, t("un.deleted"));
          }}>{t("un.delete")}</button>}
          {own && hasNfc() && (
            <button type="button" className="mk-button mk-button--ghost" onClick={() => {
              const lock = window.confirm(t("un.nfc.lock"));
              void run(() => writeTag(m.labelUrl(own).toLowerCase(), lock), t("un.nfc.done"));
            }}>{t("un.nfc")}</button>
          )}
        </div>
      )}
      {u.state !== "retired" && (
        <div className="mk-actions">
          <button type="button" className="mk-button mk-button--ghost" onClick={() => void label("smallbox")}>{t("mt.lb.small")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => void label("article")}>{t("mt.lb.large")}</button>
          <button type="button" className="mk-button mk-button--ghost" onClick={() => void label("box")}>{t("mt.lb.package")}</button>
        </div>
      )}
      {form === "edit" && (
        <form className="mk-form" onSubmit={(e) => { e.preventDefault(); void run(() => m.changeUnit(tenantId, id, { serial: v1, name: v2 }), t("un.edited")); }}>
          <label>{t("un.serial")}<input className="mk-input" autoFocus value={v1} onChange={(e) => setV1(e.target.value)} /></label>
          <label>{t("un.name")}<input className="mk-input" placeholder={d.article?.name} value={v2} onChange={(e) => setV2(e.target.value)} /></label>
          <span>
            <button type="submit" className="mk-button">{t("mt.save")}</button>{" "}
            <button type="button" className="mk-button mk-button--ghost" onClick={() => setForm("")}>{t("mt.cancel")}</button>
          </span>
          <span className="mk-muted">{t("un.edit.hint")}</span>
        </form>
      )}
      {form === "move" && (<>
        <p className="mk-panel__hint">{t("tp.hintMove")}</p>
        <TargetPicker tenantId={tenantId} kinds={["box", "unit"]} skip={id} onPick={(x) => run(() => moveTo(x), t("un.movedTo", { name: x.name }))} />
      </>)}
      {form === "install" && (u.parentId ? (
        <form className="mk-form" onSubmit={(e) => { e.preventDefault(); void run(() => m.changeUnit(tenantId, id, { parentId: null }), t("un.takenout")); }}>
          <p>{t("un.takeout.hint", { name: d.parent?.articleName ?? "" })}</p>
          <button type="submit" className="mk-button">{t("un.takeout")}</button>
        </form>
      ) : (
        <>
          <p className="mk-panel__hint">{t("tp.hintInstall")}</p>
          <TargetPicker tenantId={tenantId} kinds={["unit"]} skip={id} onPick={(x) => run(() => m.changeUnit(tenantId, id, { parentId: x.id }), t("un.installed"))} />
        </>
      ))}
      {form === "link" && (<>
        <div className="mk-seg" role="radiogroup" aria-label={t("lk.how")}>
          {m.LINK_RELS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={rel === r}
              className={`mk-seg__option${rel === r ? " mk-seg__option--on" : ""}`} onClick={() => setRel(r)}>{t(`lk.rel.${r}`)}</button>
          ))}
        </div>
        <p className="mk-panel__hint">{t("lk.hintTo")}</p>
        <TargetPicker tenantId={tenantId} kinds={["unit"]} skip={id} onPick={(x) => run(async () => {
          const got = await m.linkUnit(tenantId, id, rel, x.id);
          if (got.connectors && !got.connectors.fits.length) throw new Error(t("lk.linkedNoFit"));
        }, t("lk.linked"))} />
      </>)}
      {form === "flash" && (
        <form className="mk-form" onSubmit={(e) => { e.preventDefault(); void run(() => m.changeUnit(tenantId, id, { firmware: { name: v1, version: v2 } }), t("un.flashed")); }}>
          <input className="mk-input" autoFocus placeholder={t("un.flash.name")} value={v1} onChange={(e) => setV1(e.target.value)} />
          <input className="mk-input" placeholder={t("un.flash.version")} value={v2} onChange={(e) => setV2(e.target.value)} />
          <button type="submit" className="mk-button" disabled={!v1.trim() || !v2.trim()}>{t("mt.save")}</button>
        </form>
      )}
      {form === "alias" && (
        <>
          <p className="mk-panel__hint">{t("un.alias.code")}</p>
          <CameraScanner auto onFound={(raw) => void run(() => m.bindCode(tenantId, raw, "unit", id), t("un.aliased"))} />
          <span className="mk-muted">{t("un.alias.hint")}</span>
        </>
      )}
      {form && form !== "edit" && (
        <p><button type="button" className="mk-button mk-button--ghost" onClick={() => { setForm(""); setV1(""); setV2(""); }}>{t("mt.cancel")}</button></p>
      )}
      {d.article && u.state !== "retired" && <TakeForProduct tenantId={tenantId} article={d.article} unit={u} onDone={load} />}
      {ok && <p className="mk-ok" role="status">{ok}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}
      {d.codes.length > 0 && <p className="mk-muted">{t("mt.codes")}: {d.codes.map((c) => <code key={c.pk} className="mk-id">{c.kind === "m5" ? c.value : `${c.kind}:${c.value}`}</code>)}</p>}
      <Pictures tenantId={tenantId} ownerId={u.id} pictures={d.pictures} onChanged={load} title={t("pic.unit")} />
      {d.pictures.length === 0 && d.articlePictures.length > 0 && (
        <div className="mk-pics__grid">{d.articlePictures.map((p) => <img key={p.id} src={p.url} alt={t("pic.alt")} loading="lazy" />)}</div>
      )}
      <History movements={d.movements} />
    </div>
  );
}

/** Take this article (or this unit) for a product, or give it back. */
function TakeForProduct({ tenantId, article, unit, onDone }: { tenantId: string; article: m.Article; unit?: m.Unit; onDone?: () => void }) {
  const { t } = useT();
  const [spaces, setSpaces] = React.useState<Space[]>([]);
  const [space, setSpace] = React.useState(unit?.spaceId ?? "");
  const [qty, setQty] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState<string | null>(null);
  React.useEffect(() => { void listSpaces().then((vs) => setSpaces(vs.filter((v) => v.tenantId === tenantId))); }, [tenantId]);
  const go = async (s: m.Step) => {
    setError(null); setOk(null);
    try {
      await m.step(s, space, article.id, unit ? { unitId: unit.id } : { qty });
      setOk(t(`wm.done.${s}`)); onDone?.();
    } catch (e) { setError(message(e)); }
  };
  const steps: m.Step[] = !unit ? ["reserve"] : unit.state === "in-stock" ? ["reserve"] : unit.state === "reserved" ? ["consume", "release"] : unit.state === "in-use" ? ["return"] : [];
  if (!steps.length || !spaces.length) return null;
  return (
    <div className="mk-take">
      <h3 className="mk-panel__sub">{t("un.forproduct")}</h3>
      <div className="mk-toolbar">
        <select className="mk-select" value={space} onChange={(e) => setSpace(e.target.value)} disabled={Boolean(unit?.spaceId)} aria-label={t("shell.space")}>
          <option value="">{t("un.whichproduct")}</option>
          {spaces.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        {!unit && <input className="mk-input mk-input--num" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label={t("wm.qty")} />}
        {steps.map((s) => (
          <button key={s} type="button" className={s === "reserve" || s === "consume" ? "mk-button" : "mk-button mk-button--ghost"}
            disabled={!space} onClick={() => void go(s)}>{t(`wm.${s}`)}</button>
        ))}
      </div>
      {ok && <p className="mk-ok" role="status">{ok}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}

export default CardPage;
export const Head: HeadFC = () => <title>Card · maker5.cloud</title>;
