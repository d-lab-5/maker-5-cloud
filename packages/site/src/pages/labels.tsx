import * as React from "react";
import type { HeadFC } from "gatsby";
import { Shell } from "../components/Shell";
import { QueueSheet } from "../components/Labels";
import { DesignSvg, boxOf, type Design, type El } from "../components/LabelDesign";
import { CATEGORIES, searchSymbols, type Lang, twinOf } from "../lib/symbols";
import { LABEL_SIZES, sizeLabel } from "../lib/labelSizes";
import { changeLabels, enqueueDesigns, queueCount, readLabels, useQueue } from "../lib/labelQueue";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";

/**
 * Labels (ADR-0036 in maker-5-shared): design a label of any size on a
 * centimetre grid, with text, symbols (NF C 15-100, scenes), a QR code, lines
 * and frames; keep labels in folders; put them in the one print queue with
 * the stock's labels (ADR-0035). A label is data: numbers, short texts and
 * symbol ids; the same drawing is printed at 1:1.
 */

interface Folder { id: string; name: string }
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const snap = (v: number, step: number) => Math.round(v / step) * step;
const round = (v: number) => Math.round(v * 10) / 10;

const LabelsPage: React.FC = () => {
  const { t } = useT();
  const [folders, setFolders] = React.useState<Folder[] | null>(null);
  const [folder, setFolder] = React.useState("");
  const [designs, setDesigns] = React.useState<Design[]>([]);
  const [open, setOpen] = React.useState<Design | null>(null);
  const [queueOpen, setQueueOpen] = React.useState(false);
  const [error, setError] = React.useState("");
  const { jobs } = useQueue();

  const loadFolders = React.useCallback(async () => {
    const fs = await readLabels<Folder[]>("folders");
    setFolders(fs);
    setFolder((f) => f || fs[0]?.id || "");
  }, []);
  const loadDesigns = React.useCallback(async () => {
    if (folder) setDesigns(await readLabels<Design[]>("designs", { folderId: folder }));
    else setDesigns([]);
  }, [folder]);
  React.useEffect(() => { loadFolders().catch((e) => setError(message(e))); }, [loadFolders]);
  React.useEffect(() => { loadDesigns().catch((e) => setError(message(e))); }, [loadDesigns]);

  const run = async (f: () => Promise<unknown>) => {
    setError("");
    try { await f(); } catch (e) { setError(message(e)); }
  };
  const newFolder = () => run(async () => {
    const name = window.prompt(t("lb2.folder.name"));
    if (!name?.trim()) return;
    const f = await changeLabels<Folder>("saveFolder", { name: name.trim() });
    await loadFolders(); setFolder(f.id);
  });
  const renameFolder = (f: Folder) => run(async () => {
    const name = window.prompt(t("lb2.folder.name"), f.name);
    if (!name?.trim() || name.trim() === f.name) return;
    await changeLabels("saveFolder", { id: f.id, name: name.trim() }); await loadFolders();
  });
  const deleteFolder = (f: Folder) => run(async () => {
    if (!window.confirm(t("lb2.folder.delete.ask", { name: f.name }))) return;
    await changeLabels("deleteFolder", { id: f.id });
    setFolder(""); await loadFolders();
  });
  const newDesign = () => {
    if (!folder) return;
    const s = LABEL_SIZES[1];
    setOpen({ folderId: folder, name: t("lb2.new.name"), w: s.w, h: s.h, r: s.r, els: [] });
  };
  const duplicate = (d: Design) => run(async () => {
    await changeLabels("saveDesign", { design: { ...d, id: undefined, name: `${d.name} (2)` } }); await loadDesigns();
  });
  const queueAll = () => run(async () => {
    if (designs.length) await enqueueDesigns(designs.map((d) => ({ designId: d.id! })));
  });

  if (open) {
    return (
      <Shell active="labels" title={t("lb2.title")}>
        <Editor initial={open} folders={folders ?? []} onClose={() => { setOpen(null); void loadDesigns(); }} />
      </Shell>
    );
  }
  return (
    <Shell active="labels" title={t("lb2.title")}>
      <p className="mk-muted">{t("lb2.intro")}</p>
      {error && <p className="mk-error" role="alert">{error}</p>}
      <div className="mk-lbd">
        <aside className="mk-lbd__folders">
          <div className="mk-lbd__head">
            <strong>{t("lb2.folders")}</strong>
            <button type="button" className="mk-button mk-button--ghost" onClick={() => void newFolder()}>{t("lb2.folder.new")}</button>
          </div>
          {folders === null ? <p className="mk-muted">…</p> : !folders.length ? <p className="mk-muted">{t("lb2.folders.none")}</p> : (
            <ul className="mk-lbd__list">
              {folders.map((f) => (
                <li key={f.id}>
                  <button type="button" className={`mk-lbd__folder${f.id === folder ? " mk-lbd__folder--on" : ""}`} onClick={() => setFolder(f.id)}>{f.name}</button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="mk-button" onClick={() => setQueueOpen(true)}>{t("lq.open", { n: queueCount(jobs) })}</button>
        </aside>
        <section className="mk-lbd__main">
          {folder && (() => {
            const f = folders?.find((x) => x.id === folder);
            return (
              <div className="mk-lbd__head">
                <strong>{f?.name}</strong>
                <button type="button" className="mk-button" onClick={newDesign}>{t("lb2.new")}</button>
                <button type="button" className="mk-button mk-button--ghost" disabled={!designs.length} onClick={() => void queueAll()}>{t("lb2.queueAll", { n: designs.length })}</button>
                {f && <button type="button" className="mk-linkbutton" onClick={() => void renameFolder(f)}>{t("lb2.folder.rename")}</button>}
                {f && <button type="button" className="mk-linkbutton" onClick={() => void deleteFolder(f)}>{t("lb2.folder.delete")}</button>}
              </div>
            );
          })()}
          {folder && !designs.length && <p className="mk-muted">{t("lb2.empty")}</p>}
          <ul className="mk-lbd__grid">
            {designs.map((d) => (
              <li key={d.id} className="mk-lbd__card">
                <button type="button" className="mk-lbd__thumb" onClick={() => setOpen(d)} aria-label={d.name}>
                  <DesignSvg d={d} outline style={{ maxWidth: "100%", height: "auto" }} />
                </button>
                <span className="mk-lbd__name">{d.name}</span>
                <span className="mk-muted">{sizeLabel(d)}</span>
                <span className="mk-lbd__actions">
                  <button type="button" className="mk-linkbutton" onClick={() => void run(() => enqueueDesigns([{ designId: d.id! }]))}>{t("lb2.queue")}</button>
                  <button type="button" className="mk-linkbutton" onClick={() => void duplicate(d)}>{t("lb2.duplicate")}</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {queueOpen && <QueueSheet onClose={() => setQueueOpen(false)} />}
    </Shell>
  );
};

/* ------------------------------------------------------------------ editor -- */

type Frame = Pick<Design, "w" | "h" | "r" | "els">;

function Editor({ initial, folders, onClose }: { initial: Design; folders: Folder[]; onClose: () => void }) {
  const { t, lang } = useT();
  const [d, setD] = React.useState<Design>(initial);
  const [past, setPast] = React.useState<Frame[]>([]);
  const [future, setFuture] = React.useState<Frame[]>([]);
  const [sel, setSel] = React.useState<number | null>(null);
  const [zoom, setZoom] = React.useState(4);
  const [grid, setGrid] = React.useState(true);
  const [picker, setPicker] = React.useState(false);
  const [copies, setCopies] = React.useState(1);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(Boolean(initial.id));
  const drag = React.useRef<{ i: number; dx: number; dy: number; moved: boolean } | null>(null);
  const svg = React.useRef<SVGSVGElement>(null);

  /** A change that undo can take back. */
  const edit = (next: Partial<Design>, record = true) => {
    if (record) { setPast((p) => [...p.slice(-80), { w: d.w, h: d.h, r: d.r, els: d.els }]); setFuture([]); }
    setD((x) => ({ ...x, ...next })); setSaved(false);
  };
  const setEl = (i: number, e: Partial<El>, record = true) => edit({ els: d.els.map((x, j) => (j === i ? ({ ...x, ...e } as El) : x)) }, record);
  const add = (e: El) => { edit({ els: [...d.els, e] }); setSel(d.els.length); };
  const remove = () => { if (sel === null) return; edit({ els: d.els.filter((_, j) => j !== sel) }); setSel(null); };
  /** A copy of an element, 2 mm down and right, on top; its line end moves with it. */
  const placeCopy = (e: El) => {
    if (d.els.length >= MAX_ELS) return;
    const c = { ...e, x: round(e.x + 2), y: round(e.y + 2), ...(e.t === "line" ? { x2: round(e.x2 + 2), y2: round(e.y2 + 2) } : {}) } as El;
    add(c);
  };
  const duplicate = () => { if (sel !== null) placeCopy(d.els[sel]); };
  const toFront = () => { if (sel === null) return; const e = d.els[sel]; const els = d.els.filter((_, j) => j !== sel); els.push(e); edit({ els }); setSel(els.length - 1); };
  const toBack = () => { if (sel === null) return; const e = d.els[sel]; edit({ els: [e, ...d.els.filter((_, j) => j !== sel)] }); setSel(0); };
  const undo = () => { const p = past[past.length - 1]; if (!p) return; setFuture((f) => [{ w: d.w, h: d.h, r: d.r, els: d.els }, ...f]); setPast(past.slice(0, -1)); setD((x) => ({ ...x, ...p })); };
  const redo = () => { const f = future[0]; if (!f) return; setPast((p) => [...p, { w: d.w, h: d.h, r: d.r, els: d.els }]); setFuture(future.slice(1)); setD((x) => ({ ...x, ...f })); };

  const save = async (): Promise<string | null> => {
    setError("");
    try {
      const out = await changeLabels<Design>("saveDesign", { design: d });
      setD((x) => ({ ...x, id: out.id })); setSaved(true);
      return out.id ?? null;
    } catch (e) { setError(message(e)); return null; }
  };
  const queue = async () => {
    const id = saved && d.id ? d.id : await save();
    if (id) await enqueueDesigns([{ designId: id, copies }]).catch((e) => setError(message(e)));
  };
  const del = async () => {
    if (!d.id) { onClose(); return; }
    if (!window.confirm(t("lb2.delete.ask", { name: d.name }))) return;
    try { await changeLabels("deleteDesign", { id: d.id }); onClose(); } catch (e) { setError(message(e)); }
  };

  // the pointer in mm on the label
  const at = (ev: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * d.w, y: ((ev.clientY - r.top) / r.height) * d.h };
  };
  const down = (ev: React.PointerEvent) => {
    const p = at(ev);
    // the topmost element under the pointer
    let hit: number | null = null;
    for (let i = d.els.length - 1; i >= 0; i--) {
      const b = boxOf(d.els[i]);
      if (p.x >= b.x - 0.5 && p.x <= b.x + b.w + 0.5 && p.y >= b.y - 0.5 && p.y <= b.y + b.h + 0.5) { hit = i; break; }
    }
    setSel(hit);
    if (hit === null) return;
    const e = d.els[hit];
    drag.current = { i: hit, dx: p.x - e.x, dy: p.y - e.y, moved: false };
    (ev.target as Element).setPointerCapture?.(ev.pointerId);
  };
  const move = (ev: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const p = at(ev), step = ev.shiftKey ? 5 : 1;
    const e = d.els[g.i];
    const x = snap(p.x - g.dx, step), y = snap(p.y - g.dy, step);
    if (x === e.x && y === e.y) return;
    if (!g.moved) { setPast((ps) => [...ps.slice(-80), { w: d.w, h: d.h, r: d.r, els: d.els }]); setFuture([]); g.moved = true; }
    const shift = e.t === "line" ? { x2: round(e.x2 + x - e.x), y2: round(e.y2 + y - e.y) } : {};
    setEl(g.i, { x, y, ...shift } as Partial<El>, false);
  };
  const up = () => { drag.current = null; };

  React.useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") { ev.preventDefault(); redo(); return; }
      // copy and paste, also from one label to another while the page is open
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "v" && clipboard) { ev.preventDefault(); placeCopy(clipboard); return; }
      if (sel === null) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "c") { ev.preventDefault(); clipboard = { ...d.els[sel] } as El; return; }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "d") { ev.preventDefault(); duplicate(); return; }
      const step = ev.shiftKey ? 5 : 0.5;
      const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (dir[ev.key]) {
        ev.preventDefault();
        const e = d.els[sel], [dx, dy] = dir[ev.key];
        setEl(sel, { x: round(e.x + dx), y: round(e.y + dy), ...(e.t === "line" ? { x2: round(e.x2 + dx), y2: round(e.y2 + dy) } : {}) } as Partial<El>);
      }
      if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); remove(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const preset = LABEL_SIZES.find((s) => s.w === d.w && s.h === d.h)?.id ?? "";
  const e = sel !== null ? d.els[sel] : null;
  const mid = { x: round(d.w / 2), y: round(d.h / 2) };
  return (
    <div className="mk-lbe">
      <div className="mk-lbe__bar">
        <input className="mk-input" value={d.name} maxLength={80} onChange={(ev) => edit({ name: ev.target.value } as Partial<Design>, false)} aria-label={t("lb2.name")} />
        <select className="mk-select" value={preset} aria-label={t("lb2.size")}
          onChange={(ev) => { const s = LABEL_SIZES.find((x) => x.id === ev.target.value); if (s) edit({ w: s.w, h: s.h, r: s.r }); }}>
          <option value="">{t("lb2.size.custom")}</option>
          {LABEL_SIZES.map((s) => <option key={s.id} value={s.id}>{sizeLabel(s)}</option>)}
        </select>
        <label className="mk-muted">{t("lb2.w")} <input className="mk-input mk-input--num" type="number" min={5} max={200} step={0.5} value={d.w} onChange={(ev) => edit({ w: Number(ev.target.value) || d.w })} /></label>
        <label className="mk-muted">{t("lb2.h")} <input className="mk-input mk-input--num" type="number" min={5} max={287} step={0.5} value={d.h} onChange={(ev) => edit({ h: Number(ev.target.value) || d.h })} /></label>
        <label className="mk-muted">{t("lb2.r")} <input className="mk-input mk-input--num" type="number" min={0} max={20} step={0.5} value={d.r} onChange={(ev) => edit({ r: Number(ev.target.value) || 0 })} /></label>
        <select className="mk-select" value={d.folderId} aria-label={t("lb2.folder")} onChange={(ev) => edit({ folderId: ev.target.value } as Partial<Design>, false)}>
          {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </div>
      <div className="mk-lbe__bar">
        <button type="button" className="mk-button mk-button--ghost" onClick={() => add({ t: "text", x: 2, y: Math.min(d.h - 2, 6), text: t("lb2.text.default"), size: 4 })}>{t("lb2.add.text")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={() => setPicker(true)}>{t("lb2.add.symbol")}</button>
        <QrButton onAdd={(data) => add({ t: "qr", x: 1, y: 1, size: Math.min(20, d.h - 2, d.w - 2), data })} />
        <button type="button" className="mk-button mk-button--ghost" onClick={() => add({ t: "line", x: 2, y: mid.y, x2: d.w - 2, y2: mid.y, w: 0.3 })}>{t("lb2.add.line")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={() => add({ t: "rect", x: 1, y: 1, w: d.w - 2, h: d.h - 2, r: 1, line: 0.3 })}>{t("lb2.add.rect")}</button>
        <span className="mk-lbe__sep" />
        <button type="button" className="mk-button mk-button--ghost" disabled={!past.length} onClick={undo} title="Ctrl+Z">↶</button>
        <button type="button" className="mk-button mk-button--ghost" disabled={!future.length} onClick={redo} title="Ctrl+Y">↷</button>
        <label className="mk-muted"><input type="checkbox" checked={grid} onChange={(ev) => setGrid(ev.target.checked)} /> {t("lb2.grid")}</label>
        <label className="mk-muted">{t("lb2.zoom")} <input type="range" min={2} max={10} step={1} value={zoom} onChange={(ev) => setZoom(Number(ev.target.value))} /></label>
      </div>

      <div className="mk-lbe__work">
        <div className="mk-lbe__canvas">
          <DesignSvg d={d} scale={zoom} outline style={{ touchAction: "none", cursor: "default" }}>
            <g pointerEvents="none">
              {grid && (
                <>
                  <defs>
                    <pattern id="mk-mm" width={1} height={1} patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#9cc3e6" strokeWidth={0.03} /></pattern>
                    <pattern id="mk-cm" width={10} height={10} patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#3b82c4" strokeWidth={0.08} /></pattern>
                  </defs>
                  <rect width={d.w} height={d.h} fill="url(#mk-mm)" />
                  <rect width={d.w} height={d.h} fill="url(#mk-cm)" />
                  {Array.from({ length: Math.floor(d.w / 10) }, (_, i) => (
                    <text key={`x${i}`} x={(i + 1) * 10 + 0.3} y={1.6} fontSize={1.4} fill="#3b82c4">{i + 1}</text>
                  ))}
                  {Array.from({ length: Math.floor(d.h / 10) }, (_, i) => (
                    <text key={`y${i}`} x={0.3} y={(i + 1) * 10 - 0.4} fontSize={1.4} fill="#3b82c4">{i + 1}</text>
                  ))}
                </>
              )}
              {e && (() => { const b = boxOf(e); return <rect x={b.x - 0.4} y={b.y - 0.4} width={b.w + 0.8} height={b.h + 0.8} fill="none" stroke="#e5484d" strokeWidth={0.2} strokeDasharray="0.8 0.5" />; })()}
            </g>
            <rect ref={svg as unknown as React.Ref<SVGRectElement>} width={d.w} height={d.h} fill="transparent"
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
          </DesignSvg>
          <p className="mk-muted">{sizeLabel(d)} · {t("lb2.hint")}</p>
        </div>

        <aside className="mk-lbe__props">
          {!e ? <p className="mk-muted">{t("lb2.props.none")}</p> : (
            <Props e={e} lang={lang as Lang} onChange={(x) => setEl(sel!, x)} onRemove={remove}
              onFront={toFront} onBack={toBack} onDuplicate={duplicate} />
          )}
        </aside>
      </div>

      {error && <p className="mk-error" role="alert">{error}</p>}
      <div className="mk-lbe__bar">
        <button type="button" className="mk-button" onClick={() => void save()}>{saved ? t("lb2.saved") : t("lb2.save")}</button>
        <label className="mk-muted">{t("lb2.copies")} <input className="mk-input mk-input--num" type="number" min={1} max={50} value={copies} onChange={(ev) => setCopies(Math.max(1, Math.min(50, Number(ev.target.value) || 1)))} /></label>
        <button type="button" className="mk-button mk-button--ghost" onClick={() => void queue()}>{t("lb2.queue")}</button>
        <button type="button" className="mk-button mk-button--ghost" onClick={() => { if (saved || window.confirm(t("lb2.leave.ask"))) onClose(); }}>{t("lb.close")}</button>
        <span className="mk-lbe__sep" />
        <button type="button" className="mk-linkbutton" onClick={() => void del()}>{t("lb2.delete")}</button>
      </div>
      {picker && <SymbolPicker lang={lang as Lang} onClose={() => setPicker(false)}
        onPick={(id) => { setPicker(false); add({ t: "symbol", x: 2, y: 2, id, size: Math.max(5, Math.min(15, d.h - 4)) }); }} />}
    </div>
  );
}

/** What Ctrl+C took, for Ctrl+V on this label or another while the page is open. */
let clipboard: El | null = null;
/** At most this many elements on a label, as the labels function allows. */
const MAX_ELS = 80;

/** The selected element's fields. */
function Props({ e, lang, onChange, onRemove, onFront, onBack, onDuplicate }: {
  e: El; lang: Lang; onChange: (x: Partial<El>) => void; onRemove: () => void; onFront: () => void; onBack: () => void; onDuplicate: () => void;
}) {
  const { t } = useT();
  const num = (k: string, v: number, opts: { min?: number; max?: number; step?: number } = {}) => (
    <label className="mk-lbe__field">{t(`lb2.f.${k}`)}
      <input className="mk-input mk-input--num" type="number" step={opts.step ?? 0.5} min={opts.min} max={opts.max} value={v}
        onChange={(ev) => onChange({ [k]: Number(ev.target.value) } as Partial<El>)} />
    </label>
  );
  const rot = (v?: number) => (
    <label className="mk-lbe__field">{t("lb2.f.rot")}
      <select className="mk-select" value={v ?? 0} onChange={(ev) => onChange({ rot: Number(ev.target.value) } as Partial<El>)}>
        {[0, 90, 180, 270].map((r) => <option key={r} value={r}>{r}°</option>)}
      </select>
    </label>
  );
  return (
    <div className="mk-lbe__propsbody">
      <strong>{t(`lb2.el.${e.t}`)}</strong>
      {e.t === "text" && (
        <>
          <label className="mk-lbe__field">{t("lb2.f.text")}
            <input className="mk-input" value={e.text} maxLength={200} onChange={(ev) => onChange({ text: ev.target.value } as Partial<El>)} />
          </label>
          {num("size", e.size, { min: 1, max: 100 })}
          <label className="mk-lbe__field"><input type="checkbox" checked={Boolean(e.bold)} onChange={(ev) => onChange({ bold: ev.target.checked } as Partial<El>)} /> {t("lb2.f.bold")}</label>
          <label className="mk-lbe__field">{t("lb2.f.align")}
            <select className="mk-select" value={e.align ?? "start"} onChange={(ev) => onChange({ align: ev.target.value } as Partial<El>)}>
              <option value="start">{t("lb2.f.align.start")}</option><option value="middle">{t("lb2.f.align.middle")}</option><option value="end">{t("lb2.f.align.end")}</option>
            </select>
          </label>
          {rot(e.rot)}
        </>
      )}
      {e.t === "symbol" && (() => {
        const hit = CATEGORIES.flatMap((c) => c.symbols).find((s) => s.id === e.id);
        return (
          <>
            <span className="mk-muted">{hit?.name[lang] ?? e.id}{hit?.iec60617 ? ` · IEC 60617 ${hit.iec60617}` : ""}{hit?.nfc15100 ? ` · NF C 15-100 ${hit.nfc15100}` : ""}</span>
            {twinOf(e.id) && (
              <button type="button" className="mk-button mk-button--ghost" onClick={() => onChange({ id: twinOf(e.id) } as Partial<El>)}>
                {t(e.id.startsWith("friendly/") ? "lb2.symbol.toTechnical" : "lb2.symbol.toFriendly")}
              </button>
            )}
            {num("size", e.size, { min: 2, max: 200 })}
            {rot(e.rot)}
          </>
        );
      })()}
      {e.t === "qr" && (
        <>
          <label className="mk-lbe__field">{t("lb2.f.data")}
            <input className="mk-input" value={e.data} maxLength={300} onChange={(ev) => onChange({ data: ev.target.value } as Partial<El>)} />
          </label>
          {num("size", e.size, { min: 5, max: 200 })}
        </>
      )}
      {e.t === "line" && <>{num("x2", e.x2)}{num("y2", e.y2)}{num("w", e.w, { min: 0.1, max: 5, step: 0.1 })}</>}
      {e.t === "rect" && <>{num("w", e.w)}{num("h", e.h)}{num("r", e.r ?? 0, { min: 0, max: 50 })}{num("line", e.line, { min: 0, max: 5, step: 0.1 })}</>}
      {num("x", e.x)}{num("y", e.y)}
      <span className="mk-lbe__row">
        <button type="button" className="mk-linkbutton" onClick={onDuplicate} title="Ctrl+D">{t("lb2.duplicateEl")}</button>
        <button type="button" className="mk-linkbutton" onClick={onFront}>{t("lb2.front")}</button>
        <button type="button" className="mk-linkbutton" onClick={onBack}>{t("lb2.back")}</button>
        <button type="button" className="mk-linkbutton" onClick={onRemove}>{t("lb2.remove")}</button>
      </span>
    </div>
  );
}

/** A QR code: a link or text, or a new Maker-5 code from one of the person's organisations. */
function QrButton({ onAdd }: { onAdd: (data: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [orgs, setOrgs] = React.useState<m.StockWorkspace[]>([]);
  const [error, setError] = React.useState("");
  React.useEffect(() => { if (open) m.stockWorkspaces().then((ws) => setOrgs(ws.filter((w) => w.admin))).catch(() => setOrgs([])); }, [open]);
  const code = async (tenantId: string) => {
    setError("");
    try { const [c] = await m.mintCodes(tenantId, 1); onAdd(m.labelUrl(c.code)); setOpen(false); } catch (e) { setError(message(e)); }
  };
  if (!open) return <button type="button" className="mk-button mk-button--ghost" onClick={() => setOpen(true)}>{t("lb2.add.qr")}</button>;
  return (
    <span className="mk-lbe__qr">
      <input className="mk-input" placeholder={t("lb2.qr.placeholder")} value={text} maxLength={300} onChange={(ev) => setText(ev.target.value)} />
      <button type="button" className="mk-button" disabled={!text.trim()} onClick={() => { onAdd(text.trim()); setOpen(false); setText(""); }}>{t("lb2.qr.add")}</button>
      {orgs.map((o) => <button key={o.id} type="button" className="mk-button mk-button--ghost" onClick={() => void code(o.id)}>{t("lb2.qr.code", { org: o.name })}</button>)}
      <button type="button" className="mk-linkbutton" onClick={() => setOpen(false)}>{t("lb.close")}</button>
      {error && <span className="mk-error">{error}</span>}
    </span>
  );
}

/** The symbol library: a category, its subcategories, or a search across all. */
function SymbolPicker({ lang, onPick, onClose }: { lang: Lang; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useT();
  // scenes first: what most labels take (ADR-0036)
  const [cat, setCat] = React.useState(CATEGORIES.find((c) => c.id === "scene")?.id ?? CATEGORIES[0].id);
  const [sub, setSub] = React.useState("");
  const [q, setQ] = React.useState("");
  const c = CATEGORIES.find((x) => x.id === cat)!;
  const list = q.trim() ? searchSymbols(q) : c.symbols.filter((s) => !sub || s.sub === sub).map((s) => ({ s, c }));
  return (
    <div className="mk-labels mk-lbe__picker" role="dialog" aria-label={t("lb2.add.symbol")}>
      <div className="mk-labels__bar">
        <strong>{t("lb2.add.symbol")}</strong>
        <input className="mk-input" placeholder={t("lb2.symbol.search")} value={q} onChange={(ev) => setQ(ev.target.value)} autoFocus />
        <button type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("lb.close")}</button>
      </div>
      {!q.trim() && (
        <div className="mk-lbe__tabs">
          {CATEGORIES.map((x) => (
            <button key={x.id} type="button" className={`mk-chip${x.id === cat ? " mk-chip--on" : ""}`} onClick={() => { setCat(x.id); setSub(""); }}>{x.name[lang]}</button>
          ))}
          <span className="mk-lbe__sep" />
          <button type="button" className={`mk-chip${!sub ? " mk-chip--on" : ""}`} onClick={() => setSub("")}>{t("lb2.symbol.all")}</button>
          {c.subs.map((s) => (
            <button key={s.id} type="button" className={`mk-chip${s.id === sub ? " mk-chip--on" : ""}`} onClick={() => setSub(s.id)}>{s.name[lang]}</button>
          ))}
        </div>
      )}
      <ul className="mk-lbe__symbols">
        {list.map(({ s, c: k }) => (
          <li key={s.id}>
            <button type="button" className="mk-lbe__symbol" onClick={() => onPick(s.id)} title={s.name[lang]}>
              <svg viewBox={(k.unit === "mm" ? s.box ?? [0, 0, 24, 24] : [0, 0, 24, 24]).join(" ")} width={48} height={48}>
                <path d={s.d} fill="none" stroke="currentColor" strokeWidth={k.unit === "icon" ? 1.6 : Math.max((s.box?.[3] ?? 24) / 48, 0.2)} strokeLinecap="round" strokeLinejoin="round" />
                {s.texts?.map((x, i) => <text key={i} x={x.x} y={x.y} fontSize={x.s} textAnchor={x.a ?? "start"} fill="currentColor">{x.v}</text>)}
              </svg>
              <span>{s.name[lang]}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mk-muted">{c.source}</p>
    </div>
  );
}

export default LabelsPage;

export const Head: HeadFC = () => <title>Labels · maker5.cloud</title>;
