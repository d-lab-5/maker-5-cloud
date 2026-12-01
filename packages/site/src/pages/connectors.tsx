import * as React from "react";
import type { HeadFC } from "gatsby";
import { CONNECTOR_LIST, connectorGroups, connectorsIn, matchesConnector, type Connector } from "@dlab5/maker-5-core";
import { Shell } from "../components/Shell";
import { Back } from "../components/Back";
import { ConnectorFace } from "../components/ConnectorFace";
import { FACES } from "../lib/connectorFaces";
import { DETAILS } from "../lib/connectorDetails";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";

/**
 * The connectors (ADR-0029 in maker-5-shared): every one the stock knows, by
 * group, each with its face drawn to scale and how to tell it from its look-
 * alikes. Searchable in any language ("hohlstecker", "type-c", "kaltgeräte").
 *
 * With ?w=<organisation> each card says how many articles have it, and links
 * to them on Materials. With &pick=<article> it is the article's picker:
 * tap the connectors it has, say plug or socket and how many, and save.
 *
 * A tap on a card (or its Details, while picking) opens its details: the face
 * large with its pins numbered, the pin table, its standard and rating, and
 * which sockets its plug also fits. ?c=<code> opens them at once.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const params = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
type Side = "" | "plug" | "socket";
interface Pick { c: string; side: Side; n: number }

const ConnectorsPage: React.FC = () => {
  const { t, lang } = useT();
  const [w, setW] = React.useState("");
  const [pickFor, setPickFor] = React.useState("");
  const [article, setArticle] = React.useState<m.Article | null>(null);
  const [list, setList] = React.useState<m.Article[]>([]);
  const [picked, setPicked] = React.useState<Pick[]>([]);
  const [q, setQ] = React.useState("");
  const [group, setGroup] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [shown, setShown] = React.useState("");

  React.useEffect(() => {
    const ws = params().get("w") ?? "", a = params().get("pick") ?? "";
    setW(ws); setPickFor(a); setShown(params().get("c") ?? "");
    if (ws) m.articles(ws).then(setList).catch(() => setList([]));
    if (ws && a) m.article(ws, a).then((d) => {
      setArticle(d.article);
      setPicked((d.article.connectors ?? []).map((x) => ({ c: x.c, side: x.side ?? "", n: x.n ?? 1 })));
    }).catch((e) => setError(message(e)));
  }, []);

  const count = React.useMemo(() => {
    const n: Record<string, number> = {};
    for (const a of list) for (const x of new Set((a.connectors ?? []).map((y) => y.c))) n[x] = (n[x] ?? 0) + 1;
    return n;
  }, [list]);
  const picking = Boolean(pickFor);
  const isOn = (c: string) => picked.some((x) => x.c === c);
  const toggle = (c: string) => setPicked((had) => (had.some((x) => x.c === c) ? had.filter((x) => x.c !== c) : [...had, { c, side: "", n: 1 }]));
  const change = (i: number, patch: Partial<Pick>) => setPicked((had) => had.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const back = `/materials/?w=${w}&a=${pickFor}`;
  const save = async () => {
    setBusy(true); setError("");
    try {
      await m.articleConnectors(w, pickFor, picked.map((x) => ({ c: x.c, ...(x.side ? { side: x.side } : {}), ...(x.n > 1 ? { n: x.n } : {}) })));
      window.location.assign(back);
    } catch (e) { setError(message(e)); setBusy(false); }
  };
  const name = (c: Connector) => c.label[lang] ?? c.label.en;
  const hint = (c: Connector) => c.hint?.[lang] ?? c.hint?.en;
  const groups = connectorGroups().filter((g) => !group || g.code === group);
  const show = (c: string) => {
    setShown(c);
    const u = new URL(window.location.href);
    if (c) u.searchParams.set("c", c); else u.searchParams.delete("c");
    window.history.replaceState(null, "", u.toString());
  };

  return (
    <Shell active="materials" title={t("cn.title")}>
      <Back parent={picking ? back : w ? `/materials/?w=${w}` : "/materials/"} label={picking ? t("cn.backArticle") : t("cn.backStock")} />
      <div className="mk-pagehead">
        <h1>{picking ? t("cn.pickFor", { name: article?.name ?? "…" }) : t("cn.title")}</h1>
        {picking && <a className="mk-button mk-button--ghost" href={back}>{t("mt.cancel")}</a>}
      </div>
      <p className="mk-panel__hint">{t(picking ? "cn.pickHint" : "cn.hint")}</p>
      <div className="mk-toolbar mk-conn__tools">
        <input className="mk-input" type="search" placeholder={t("cn.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("cn.search")} autoFocus />
        <div className="mk-seg" role="tablist">
          <button type="button" className={`mk-seg__option${group ? "" : " mk-seg__option--on"}`} onClick={() => setGroup("")}>{t("cn.all")}</button>
          {connectorGroups().map((g) => (
            <button key={g.code} type="button" className={`mk-seg__option${group === g.code ? " mk-seg__option--on" : ""}`} onClick={() => setGroup(g.code)}>{name(g)}</button>
          ))}
        </div>
      </div>
      {picking && (
        <div className="mk-conn__picked" aria-live="polite">
          {picked.length === 0 ? <span className="mk-muted">{t("cn.noneYet")}</span> : picked.map((x, i) => {
            const c = CONNECTOR_LIST.find((y) => y.code === x.c);
            return (
              <div key={x.c} className="mk-conn__chip">
                <ConnectorFace code={x.c} height={28} scale={false} />
                <b>{c ? name(c) : x.c}</b>
                <select className="mk-select" value={x.side} onChange={(e) => change(i, { side: e.target.value as Side })} aria-label={t("cn.side")}>
                  <option value="">{t("cn.sideAny")}</option>
                  <option value="plug">{t("cn.plug")}</option>
                  <option value="socket">{t("cn.socket")}</option>
                </select>
                <input className="mk-input mk-input--num" type="number" min={1} max={99} value={x.n} aria-label={t("cn.count")}
                  onChange={(e) => change(i, { n: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} />
                <button type="button" className="mk-linkbutton" onClick={() => toggle(x.c)} aria-label={t("cn.remove")}>×</button>
              </div>
            );
          })}
          <button type="button" className="mk-button" disabled={busy || !w} onClick={() => void save()}>{busy ? "…" : t("cn.save", { n: picked.length })}</button>
          {error && <p className="mk-error" role="alert">{error}</p>}
        </div>
      )}
      {!picking && error && <p className="mk-error" role="alert">{error}</p>}
      {groups.map((g) => {
        const items = connectorsIn(g.code).filter((c) => matchesConnector(c, q));
        if (!items.length) return null;
        return (
          <section key={g.code} className="mk-conn__group">
            <h2>{name(g)}</h2>
            <div className="mk-conn__grid">
              {items.map((c) => {
                const on = isOn(c.code);
                const inner = (
                  <>
                    <div className="mk-conn__face">{FACES[c.code] ? <ConnectorFace code={c.code} height={88} title={name(c)} /> : null}</div>
                    <b>{name(c)}</b>
                    {FACES[c.code] && <span className="mk-muted mk-conn__size">{FACES[c.code].size}{FACES[c.code].view === "side" ? ` · ${t("cn.side_view")}` : ""}</span>}
                    {hint(c) && <span className="mk-conn__hint">{hint(c)}</span>}
                  </>
                );
                return picking ? (
                  <div key={c.code} className="mk-conn__pickcard">
                    <button type="button" className={`mk-conn__card${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => toggle(c.code)}>{inner}</button>
                    <button type="button" className="mk-linkbutton mk-conn__info" onClick={() => show(c.code)}>{t("cn.details")}</button>
                  </div>
                ) : (
                  <div key={c.code} className="mk-conn__card">
                    <button type="button" className="mk-conn__open" onClick={() => show(c.code)} aria-label={`${name(c)} · ${t("cn.details")}`}>{inner}</button>
                    {w && (count[c.code]
                      ? <a href={`/materials/?w=${w}&conn=${c.code}`}>{t("cn.articles", { n: count[c.code] })}</a>
                      : <span className="mk-muted">{t("cn.noArticles")}</span>)}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {shown && <ConnectorDetail code={shown} onClose={() => show("")} onOpen={show} w={w} count={count[shown] ?? 0} />}
    </Shell>
  );
};

/** One connector, large: its face with the pins numbered, the pin table, what its plug also fits. */
function ConnectorDetail({ code, onClose, onOpen, w, count }: { code: string; onClose: () => void; onOpen: (c: string) => void; w: string; count: number }) {
  const { t, lang } = useT();
  const c = CONNECTOR_LIST.find((x) => x.code === code && x.group);
  const close = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  if (!c) return null;
  const name = (x: Connector) => x.label[lang] ?? x.label.en;
  const d = DETAILS[code];
  const face = FACES[code];
  const group = CONNECTOR_LIST.find((x) => x.code === c.group);
  const fits = (c.fits ?? []).map((f) => CONNECTOR_LIST.find((x) => x.code === f)).filter(Boolean) as Connector[];
  const takes = CONNECTOR_LIST.filter((x) => x.fits?.includes(code));
  const chips = (list: Connector[]) => list.map((x) => (
    <button key={x.code} type="button" className="mk-chip mk-linkbutton" onClick={() => onOpen(x.code)}>{name(x)}</button>
  ));
  return (
    <div className="mk-conn__detail" role="dialog" aria-modal="true" aria-label={name(c)} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mk-conn__sheet">
        <div className="mk-pagehead">
          <h2>{name(c)}</h2>
          <button ref={close} type="button" className="mk-button mk-button--ghost" onClick={onClose}>{t("cn.close")}</button>
        </div>
        <p className="mk-muted">{group ? name(group) : ""}{face ? ` · ${face.size}` : ""}{face?.view === "side" ? ` · ${t("cn.side_view")}` : ""}</p>
        {face && <div className="mk-conn__face"><ConnectorFace code={code} height={240} title={name(c)} numbers /></div>}
        {(c.hint?.[lang] ?? c.hint?.en) && <p>{c.hint?.[lang] ?? c.hint?.en}</p>}
        <dl className="mk-facts">
          {d?.std && <><dt>{t("cn.std")}</dt><dd>{d.std}</dd></>}
          {d?.rating && <><dt>{t("cn.rating")}</dt><dd>{d.rating}</dd></>}
          {fits.length > 0 && <><dt>{t("cn.fits")}</dt><dd>{chips(fits)}</dd></>}
          {takes.length > 0 && <><dt>{t("cn.takes")}</dt><dd>{chips(takes)}</dd></>}
          {c.words && <><dt>{t("cn.words")}</dt><dd className="mk-muted">{c.words}</dd></>}
        </dl>
        {d?.pins && (<>
          <h3 className="mk-panel__sub">{t("cn.pins")}</h3>
          <table>
            <thead><tr><th>{t("cn.pin")}</th><th>{t("cn.signal")}</th></tr></thead>
            <tbody>{d.pins.map(([pin, sig]) => <tr key={pin}><td>{pin}</td><td>{sig}</td></tr>)}</tbody>
          </table>
        </>)}
        {d?.note && <p className="mk-panel__hint">{d.note[lang as "en" | "de" | "fr"] ?? d.note.en}</p>}
        {w && count > 0 && <p><a href={`/materials/?w=${w}&conn=${code}`}>{t("cn.articles", { n: count })}</a></p>}
      </div>
    </div>
  );
}

export default ConnectorsPage;
export const Head: HeadFC = () => <title>Connectors · maker5.cloud</title>;
