import * as React from "react";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";
import { Camera } from "./Camera";
import { useComputer } from "./PhoneHandoff";

/**
 * "What is this?" (ADR-0028 in maker-5-shared), on the phone or the PC: a
 * thing nobody has named yet. Photos (from all sides, and of the rating plate
 * or the markings), a note, maybe where it lies; then it waits in the intake.
 * An agent, claude.ai through the connector or the edge's, looks at the photos
 * and says what it is; an admin checks it in on Materials → Intake, and says
 * where it goes. Nothing is in the stock before.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const ORG_KEY = "mk.ask.org";

export function Ask() {
  const { t } = useT();
  const [orgs, setOrgs] = React.useState<m.StockWorkspace[] | null>(null);
  const [tenantId, setTenantId] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [note, setNote] = React.useState("");
  const [qty, setQty] = React.useState("");
  const [places, setPlaces] = React.useState<m.Box[]>([]);
  const [placeId, setPlaceId] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  const [sent, setSent] = React.useState<m.IntakeItem | null>(null);
  // on a PC the file input's `capture` opens a file dialog: the camera opens in the page instead
  const computer = useComputer();
  const [camera, setCamera] = React.useState(false);

  React.useEffect(() => {
    m.stockWorkspaces().then((w) => {
      setOrgs(w);
      let kept = "";
      try { kept = window.localStorage.getItem(ORG_KEY) ?? ""; } catch { /* no storage */ }
      setTenantId(w.find((x) => x.id === kept)?.id ?? w[0]?.id ?? "");
    }).catch((e) => setError(message(e)));
  }, []);
  React.useEffect(() => {
    if (!tenantId) return;
    try { window.localStorage.setItem(ORG_KEY, tenantId); } catch { /* no storage */ }
    m.boxes(tenantId).then(setPlaces).catch(() => setPlaces([]));
  }, [tenantId]);

  // previews of the photos taken, freed when they go
  const urls = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  React.useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const pics = Array.from(list).filter((f) => f.type.startsWith("image/"));
    setFiles((had) => [...had, ...pics].slice(0, m.MAX_ASK_PHOTOS));
  };

  const send = async () => {
    setError("");
    try {
      setBusy(t("ask.sending"));
      const item = await m.intakeAsk(tenantId, { note: note.trim() || undefined, qty: qty ? Number(qty) : undefined, placeId: placeId || undefined });
      for (let i = 0; i < files.length; i++) {
        setBusy(t("ask.uploading", { i: i + 1, n: files.length }));
        await m.intakePhoto(tenantId, item.id, files[i], m.ASK_PHOTO_PX);
      }
      setSent(item);
      setFiles([]); setNote(""); setQty(""); setPlaceId("");
    } catch (e) { setError(message(e)); } finally { setBusy(""); }
  };

  if (orgs && !orgs.length) return <p className="mk-muted">{t("ask.noOrg")}</p>;
  if (sent) return (
    <div className="mk-card" role="status">
      <p><b>{t("ask.sent")}</b></p>
      <p className="mk-panel__hint">{t("ask.sentHint")}</p>
      <div className="mk-toolbar">
        <button type="button" className="mk-button" onClick={() => setSent(null)}>{t("ask.next")}</button>
        <a className="mk-button mk-button--ghost" href={`/materials/?w=${sent.tenantId}&tab=intake`}>{t("ask.inbox")}</a>
      </div>
    </div>
  );
  return (
    <form className="mk-card mk-form mk-ask" onSubmit={(e) => { e.preventDefault(); if (files.length && tenantId && !busy) void send(); }}>
      <p className="mk-panel__hint">{t("ask.hint")}</p>
      {orgs && orgs.length > 1 && (
        <select className="mk-select" value={tenantId} onChange={(e) => setTenantId(e.target.value)} aria-label={t("ask.org")}>
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      )}
      {files.length > 0 && (
        <div className="mk-ask__photos">
          {urls.map((u, i) => (
            <figure key={u}>
              <img src={u} alt={t("ib.photo")} />
              <button type="button" className="mk-linkbutton" onClick={() => setFiles((f) => f.filter((_, j) => j !== i))}>{t("ask.remove")}</button>
            </figure>
          ))}
        </div>
      )}
      {camera && (
        <Camera left={m.MAX_ASK_PHOTOS - files.length} onClose={() => setCamera(false)}
          onPhoto={(f) => setFiles((had) => [...had, f].slice(0, m.MAX_ASK_PHOTOS))} />
      )}
      {files.length < m.MAX_ASK_PHOTOS && !camera && (
        <div className="mk-toolbar">
          {computer ? (
            <button type="button" className="mk-button" onClick={() => setCamera(true)}>
              {files.length ? t("ask.takeMore", { n: files.length, max: m.MAX_ASK_PHOTOS }) : t("ask.take")}</button>
          ) : (
            <label className="mk-button">
              {files.length ? t("ask.takeMore", { n: files.length, max: m.MAX_ASK_PHOTOS }) : t("ask.take")}
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
            </label>
          )}
          <label className="mk-button mk-button--ghost">
            {t("ask.choose")}
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      )}
      <textarea className="mk-input" rows={2} maxLength={500} placeholder={t("ask.note")} aria-label={t("ask.note")}
        value={note} onChange={(e) => setNote(e.target.value)} />
      <input className="mk-input mk-input--num" type="number" min={1} placeholder={t("in.qty")} aria-label={t("in.qty")}
        value={qty} onChange={(e) => setQty(e.target.value)} />
      <select className="mk-select" value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label={t("ask.lies")}>
        <option value="">{t("ask.lies")}</option>
        {places.map((b) => <option key={b.id} value={b.id}>{b.name} · {t(`bx.kind.${b.kind}`)}{b.parentName ? ` · ${b.parentName}` : ""}</option>)}
      </select>
      <button type="submit" className="mk-button" disabled={!files.length || !tenantId || Boolean(busy)}>{busy || t("ask.send")}</button>
      {!files.length && <p className="mk-muted">{t("ask.needPhoto")}</p>}
      {error && <p className="mk-error" role="alert">{error}</p>}
    </form>
  );
}
