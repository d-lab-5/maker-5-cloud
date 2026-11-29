import * as React from "react";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The pictures of an article or a unit: shown, taken with the camera, removed. */
export function Pictures({ tenantId, ownerId, pictures, onChanged, title }: {
  tenantId: string; ownerId: string; pictures: m.PictureLink[]; onChanged: () => void; title?: string;
}) {
  const { t } = useT();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const add = async (f?: File) => {
    if (!f) return;
    setBusy(true); setError(null);
    try { await m.addPicture(tenantId, ownerId, f); onChanged(); } catch (e) { setError(message(e)); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return (
    <div className="mk-pics">
      <h3 className="mk-panel__sub">{title ?? t("pic.title")}</h3>
      <div className="mk-pics__grid">
        {pictures.map((p) => (
          <figure key={p.id} className="mk-pics__item">
            <a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={t("pic.alt")} loading="lazy" /></a>
            <figcaption className="mk-muted">
              {p.source ? t(`pic.from.${p.source}`) : p.at.slice(0, 10)}{" "}
              <button type="button" className="mk-linkbutton" onClick={() => {
                if (!window.confirm(t("pic.removeAsk"))) return;
                void m.removePicture(tenantId, ownerId, p.id).then(onChanged, (e) => setError(message(e)));
              }}>{t("pic.remove")}</button>
            </figcaption>
          </figure>
        ))}
      </div>
      {pictures.length < 6 && (
        <label className="mk-button mk-button--ghost mk-pics__add">
          {busy ? "…" : t("pic.add")}
          <input ref={input} type="file" accept="image/*" capture="environment" hidden disabled={busy}
            onChange={(e) => void add(e.target.files?.[0])} />
        </label>
      )}
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}
