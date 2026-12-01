import * as React from "react";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";
import { Camera } from "./Camera";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The pictures of an article or a unit: shown, taken with the camera in the
 * page (a PC's browser ignores a file input's camera hint), or uploaded from
 * files, several at once; removed.
 */
export function Pictures({ tenantId, ownerId, pictures, onChanged, title }: {
  tenantId: string; ownerId: string; pictures: m.PictureLink[]; onChanged: () => void; title?: string;
}) {
  const { t } = useT();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const [camera, setCamera] = React.useState(false);
  const room = 6 - pictures.length;
  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true); setError(null);
    try { for (const f of files.slice(0, room)) await m.addPicture(tenantId, ownerId, f); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); onChanged(); if (input.current) input.current.value = ""; }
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
      {room > 0 && !camera && (
        <div className="mk-toolbar">
          <button type="button" className="mk-button mk-button--ghost" disabled={busy} onClick={() => setCamera(true)}>{busy ? "…" : t("pic.camera")}</button>
          <label className="mk-button mk-button--ghost mk-pics__add">
            {t("pic.upload")}
            <input ref={input} type="file" accept="image/*" multiple hidden disabled={busy}
              onChange={(e) => void add(Array.from(e.target.files ?? []))} />
          </label>
        </div>
      )}
      {camera && <Camera left={room} onClose={() => setCamera(false)} onPhoto={(f) => void add([f])} />}
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}
