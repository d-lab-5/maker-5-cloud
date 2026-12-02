import * as React from "react";
import { Qr } from "./Qr";
import { labelUrl, markOf, type Family } from "../lib/materials";
import { useT } from "../lib/i18n";
import { A4, CABLE, pack, type Kind } from "../lib/labelPack";
import { dequeue, dequeueMany, enqueue, readLabels, setUsedTop, usedTop, useQueue, type Job, type Queued } from "../lib/labelQueue";
import { DesignSvg, type Design } from "./LabelDesign";

/**
 * Label sheets for A4 sticker paper, printed by the browser (ADR-0009 in
 * maker-5-shared; the layouts are digitalhome-pro-edge's labels.py, in mm).
 *
 *   tiny      10 mm QR and its code: an SD card, a SIM, a cable end
 *   tag       20 mm QR, code and name: a part bag, a board
 *   article   70 × 37 mm: QR, name, part number, code (24 a sheet)
 *   box       63.5 × 38.1 mm (the common address label, 21 a sheet): a
 *             30 mm QR, read from a shelf 30 to 40 cm away, the box's name
 *             in bold, its code and workspace; for a carton, a bag, a drawer
 *   smallbox  38.1 × 21.2 mm (65 a sheet): a 17 mm QR, the name and code; for
 *             a small parts box, read from 20 to 30 cm
 *   cable     88 × 15 mm, a flag: the face (12 mm QR, code, name), 20 mm that
 *             wraps the cable, then a blank as long as the face. Folded
 *             round the cable, glue to glue, it stands off as one flag
 *
 * Every label prints its code as "M5 K7Q2M9", or "DHC K7Q2M9" for a code
 * minted for smart-home devices (ADR-0022): the mark tells which inventory a
 * label belongs to at a glance (the QR itself holds our URL, and a code typed
 * with its mark is found too).
 *
 * Two ways to print: a die-cut sheet of one layout (LabelSheet, with "skip"
 * for labels already used), or the print queue on plain sticker paper
 * (QueueSheet): labels of every size collected over time and packed onto as
 * few sheets as hold them (lib/labelPack.ts), with cut guides.
 *
 * The QR holds HTTPS://<this site's host>/T/<code>: version 2 at L for tiny,
 * which is 25 modules in 10 mm (0.4 mm each, fine for a 600 dpi laser).
 * Print at 100 % ("actual size"), never "fit to page".
 * Every QR but the tiny one keeps the standard quiet zone of 4 white modules:
 * phone camera apps refuse a code whose margin is narrower, or has text in it.
 */

export interface LabelItem { code: string; title?: string; sub?: string; family?: Family }
export type Layout = "tiny" | "tag" | "article" | "box" | "smallbox" | "cable";

const SIZE: Record<Layout, { qr: number; ecc: "L" | "M" }> = {
  tiny: { qr: 10, ecc: "L" },
  tag: { qr: 20, ecc: "M" },
  article: { qr: 25, ecc: "M" },
  box: { qr: 30, ecc: "M" },
  smallbox: { qr: 17, ecc: "M" },
  cable: { qr: 12, ecc: "M" },
};

/** One label's content; its size and layout come from the class around it. */
function Label({ x, kind, className = "", style }: { x: LabelItem; kind: Layout; className?: string; style?: React.CSSProperties }) {
  const s = SIZE[kind];
  if (kind === "cable") {
    // face | wrap | blank: the fold lines are where the cable's sides go
    return (
      <div className={`mk-label mk-label--cable ${className}`} style={style}>
        <div className="mk-cable__face" style={{ width: `${CABLE.face}mm` }}>
          <div className="mk-label__qr" style={{ width: `${s.qr}mm`, height: `${s.qr}mm` }}>
            <Qr text={labelUrl(x.code)} size="100%" ecc={s.ecc} quiet={2} label={x.code} />
          </div>
          <div className="mk-label__text">
            <span className="mk-label__code"><b className="mk-label__mark">{markOf(x.family)}</b> {x.code}</span>
            {x.title && <span className="mk-label__title">{x.title}</span>}
          </div>
        </div>
        <div className="mk-cable__wrap" style={{ width: `${CABLE.wrap}mm` }} aria-hidden="true" />
        <div className="mk-cable__blank" style={{ width: `${CABLE.face}mm` }} />
      </div>
    );
  }
  return (
    <div className={`mk-label ${className}`} style={style}>
      <div className="mk-label__qr" style={{ width: `${s.qr}mm`, height: `${s.qr}mm` }}>
        <Qr text={labelUrl(x.code)} size="100%" ecc={s.ecc} quiet={kind === "tiny" ? 1 : 4} label={x.code} />
      </div>
      <div className="mk-label__text">
        <span className="mk-label__code"><b className="mk-label__mark">{markOf(x.family)}</b> {x.code}</span>
        {kind !== "tiny" && x.title && <span className="mk-label__title">{x.title}</span>}
        {(kind === "article" || kind === "box") && x.sub && <span className="mk-label__sub">{x.sub}</span>}
      </div>
    </div>
  );
}

function useLabelsOpen() {
  React.useEffect(() => {
    document.body.classList.add("mk-labels-open");
    return () => document.body.classList.remove("mk-labels-open");
  }, []);
}

export function LabelSheet({ items, layout, onClose, tenantId }: {
  items: LabelItem[]; layout: Layout; onClose: () => void; tenantId?: string;
}) {
  const { t } = useT();
  const [kind, setKind] = React.useState<Layout>(layout);
  const [skip, setSkip] = React.useState(0);
  useLabelsOpen();
  const later = () => {
    if (!tenantId) return;
    void enqueue(tenantId, items.map((x) => ({ ...x, size: kind }))).then(onClose);
  };
  return (
    <div className="mk-labels" role="dialog" aria-label={t("lb.title")}>
      <div className="mk-labels__bar mk-noprint">
        <strong>{t("lb.title")}</strong>
        <select className="mk-select" value={kind} onChange={(e) => setKind(e.target.value as Layout)} aria-label={t("lb.layout")}>
          <option value="tiny">{t("lb.tiny")}</option>
          <option value="tag">{t("lb.tag")}</option>
          <option value="article">{t("lb.article")}</option>
          <option value="box">{t("lb.box")}</option>
          <option value="smallbox">{t("lb.smallbox")}</option>
          <option value="cable">{t("lb.cable")}</option>
        </select>
        {kind === "cable" && <span className="mk-muted">{t("lb.cable.how")}</span>}
        <label className="mk-muted">{t("lb.skip")}{" "}
          <input className="mk-input mk-input--num" type="number" min={0} max={200} value={skip}
            onChange={(e) => setSkip(Math.max(0, Number(e.target.value) || 0))} />
        </label>
        <button type="button" className="mk-button" onClick={() => window.print()}>{t("lb.print")}</button>
        {tenantId && <button type="button" className="mk-button mk-button--ghost" onClick={later}>{t("lq.add", { n: items.length })}</button>}
        <button type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("lb.close")}</button>
        <span className="mk-muted">{t("lb.hint", { n: items.length })}</span>
      </div>
      <div className={`mk-sheet mk-sheet--${kind}`}>
        {Array.from({ length: skip }, (_, i) => <div key={`skip-${i}`} className="mk-label mk-label--empty" />)}
        {items.map((x) => <Label key={x.code} x={x} kind={kind} />)}
      </div>
    </div>
  );
}

/** The print queue on plain A4 sticker paper: every size and designed labels, packed, with cut guides (ADR-0035). */
export function QueueSheet({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const { jobs } = useQueue();
  const queue = jobs ?? [];
  const [designs, setDesigns] = React.useState<Map<string, Design>>(new Map());
  const [top, setTop] = React.useState(() => usedTop());
  const [guides, setGuides] = React.useState(true);
  // "all", or only the full sheets: the one not full yet stays in the queue, to be filled later
  const [only, setOnly] = React.useState<"all" | "full">("all");
  const [busy, setBusy] = React.useState(false);
  useLabelsOpen();
  const wanted = queue.some((j) => j.kind === "design");
  React.useEffect(() => {
    if (!wanted) return;
    readLabels<Design[]>("designs").then((ds) => setDesigns(new Map(ds.map((d) => [d.id!, d])))).catch(() => undefined);
  }, [wanted, jobs]);
  // a design's copies are as many labels; a design not loaded yet waits
  type Q = { item: { job: Job; n: number }; size: Kind; w?: number; h?: number };
  const items = React.useMemo(() => queue.flatMap((j): Q[] => j.kind === "design"
    ? (designs.has(j.designId!) ? Array.from({ length: j.copies || 1 }, (_, c) => ({ item: { job: j, n: c }, size: "design" as const, w: j.w, h: j.h })) : [])
    : [{ item: { job: j, n: 0 }, size: j.size! }]), [queue, designs]);
  const packed = React.useMemo(() => {
    try { return pack(items, { usedTop: top }); } catch { return null; }
  }, [items, top]);
  // the last sheet is full when no label row fits below its labels any more
  const lastFull = packed ? A4.h - packed.lastBottom < 25 : false;
  const full = packed ? (lastFull ? packed.sheets : packed.sheets.slice(0, -1)) : [];
  const shown = only === "full" ? full : packed?.sheets ?? [];
  const taken = (sheets: typeof full) => {
    const n = new Map<string, number>();
    for (const p of sheets.flat()) n.set(p.item.job.id, (n.get(p.item.job.id) ?? 0) + 1);
    return [...n].map(([id, copies]) => ({ id, copies }));
  };
  const printed = async () => {
    if (!packed) return;
    setBusy(true);
    try {
      if (only === "full" && !lastFull) {
        if (!full.length || !window.confirm(t("lq.printed.askFull", { n: full.length }))) return;
        // whole sheets were used up: the next print starts on a fresh sheet
        await dequeueMany(taken(full));
        setUsedTop(0); setTop(0);
        return;
      }
      if (!window.confirm(t("lq.printed.ask"))) return;
      // the last sheet's labels are cut off; what is left below starts the next print
      const left = A4.h - packed.lastBottom;
      setUsedTop(left >= 25 ? packed.lastBottom + A4.gap - A4.margin : 0);
      await dequeueMany(taken(packed.sheets));
      onClose();
    } finally { setBusy(false); }
  };
  const counts = (["box", "article", "cable", "smallbox", "tag", "tiny"] as const)
    .map((s) => [s, queue.filter((x) => x.size === s).length] as const).filter(([, n]) => n);
  const designed = queue.filter((j) => j.kind === "design").reduce((n, j) => n + (j.copies || 1), 0);
  const summary = [...counts.map(([s, n]) => `${n} × ${t(`lq.size.${s}`)}`), ...(designed ? [`${designed} × ${t("lq.size.design")}`] : [])];
  return (
    <div className="mk-labels" role="dialog" aria-label={t("lq.title")}>
      <div className="mk-labels__bar mk-noprint">
        <strong>{t("lq.title")}</strong>
        <span className="mk-muted">{jobs === null ? t("lq.loading") : summary.join(" · ") || t("lq.empty")}</span>
        <label className="mk-muted">{t("lq.top")}{" "}
          <input className="mk-input mk-input--num" type="number" min={0} max={280} step={5} value={top}
            onChange={(e) => { const v = Math.max(0, Math.min(280, Number(e.target.value) || 0)); setTop(v); setUsedTop(v); }} /> mm
        </label>
        <label className="mk-muted"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> {t("lq.guides")}</label>
        <select className="mk-select" value={only} onChange={(e) => setOnly(e.target.value as "all" | "full")} aria-label={t("lq.only")}>
          <option value="all">{t("lq.only.all")}</option>
          <option value="full">{t("lq.only.full", { n: full.length })}</option>
        </select>
        <button type="button" className="mk-button" disabled={!shown.length} onClick={() => window.print()}>{t("lb.print")}</button>
        <button type="button" className="mk-button mk-button--ghost" disabled={!shown.length || busy} onClick={() => void printed()}>{only === "full" ? t("lq.printed.full") : t("lq.printed")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("lb.close")}</button>
        {packed && items.length > 0 && (
          <span className="mk-muted">{t("lq.summary", {
            sheets: packed.sheets.length, fill: Math.round(packed.fill * 100),
            left: Math.max(0, Math.round(A4.h - packed.lastBottom)),
          })}</span>
        )}
      </div>
      {queue.length > 0 && (
        <details className="mk-noprint mk-lq-list">
          <summary>{t("lq.list", { n: queue.length })}</summary>
          <ul>
            {queue.map((x) => (
              <li key={x.id}>
                {x.kind === "design"
                  ? <>{designs.get(x.designId!)?.name ?? "…"} <span className="mk-muted">· {x.w} × {x.h} mm · × {x.copies}</span></>
                  : <><code className="mk-id">{x.code}</code> {x.title} <span className="mk-muted">· {t(`lq.size.${x.size}`)}</span></>}{" "}
                <button type="button" className="mk-linkbutton" onClick={() => void dequeue(x.id)}>{t("lq.remove")}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {only === "full" && packed && !full.length && <p className="mk-muted mk-noprint">{t("lq.nofull")}</p>}
      {shown.map((sheet, i) => (
        <div key={i} className={`mk-qsheet${guides ? " mk-qsheet--guides" : ""}`}>
          {i === 0 && top > 0 && <div className="mk-qsheet__used mk-noprint" style={{ height: `${A4.margin + top}mm` }}>{t("lq.usedArea")}</div>}
          {sheet.map((p) => p.size === "design"
            ? (
              <div key={`${p.item.job.id}:${p.item.n}`} className="mk-qcell mk-qcell--design"
                style={{ left: `${p.x}mm`, top: `${p.y}mm`, width: `${p.w}mm`, height: `${p.h}mm` }}>
                <DesignSvg d={designs.get(p.item.job.designId!)!} />
              </div>
            )
            : (
              <Label key={p.item.job.id} x={{ code: p.item.job.code!, title: p.item.job.title, sub: p.item.job.sub, family: p.item.job.family }}
                kind={p.size} className={`mk-k-${p.size} mk-qcell`}
                style={{ left: `${p.x}mm`, top: `${p.y}mm`, width: `${p.w}mm`, height: `${p.h}mm` }} />
            ))}
        </div>
      ))}
    </div>
  );
}

export type { Queued };
