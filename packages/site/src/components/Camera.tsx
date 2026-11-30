import * as React from "react";
import { useT } from "../lib/i18n";

/**
 * The camera in the page, for a PC (ADR-0028): a browser on a computer
 * ignores `capture` on a file input and opens a file dialog instead. This
 * asks the camera for its highest resolution (up to 4K), lets the person
 * pick among cameras, and takes the photo at the sensor's full size where
 * the browser can (ImageCapture), else the video frame. On a phone the
 * native camera (the file input) stays the better one.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Grabber = { takePhoto(): Promise<Blob> };

export function Camera({ onPhoto, onClose, left }: { onPhoto: (f: File) => void; onClose: () => void; left?: number }) {
  const { t } = useT();
  const video = React.useRef<HTMLVideoElement>(null);
  const stream = React.useRef<MediaStream | null>(null);
  const [cams, setCams] = React.useState<MediaDeviceInfo[]>([]);
  const [cam, setCam] = React.useState("");
  const [size, setSize] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [flash, setFlash] = React.useState(false);

  const stop = () => { stream.current?.getTracks().forEach((x) => x.stop()); stream.current = null; };
  React.useEffect(() => {
    let gone = false;
    (async () => {
      stop(); setError(""); setSize("");
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
          ...(cam ? { deviceId: { exact: cam } } : { facingMode: { ideal: "environment" } }),
          width: { ideal: 4096 }, height: { ideal: 3072 },
        } });
        if (gone) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined); }
        const st = s.getVideoTracks()[0]?.getSettings();
        if (st?.width) setSize(`${st.width} × ${st.height}`);
        if (!cam && st?.deviceId) setCam(st.deviceId);
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        if (!gone) setCams(all);
      } catch (e) { setError(t("cam.none", { why: message(e) })); }
    })();
    return () => { gone = true; stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam]);

  const take = async () => {
    const track = stream.current?.getVideoTracks()[0];
    const v = video.current;
    if (!track || !v) return;
    setBusy(true); setError("");
    try {
      let blob: Blob | null = null;
      const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => Grabber }).ImageCapture;
      if (IC) { try { blob = await new IC(track).takePhoto(); } catch { blob = null; } }
      if (!blob) {
        const c = document.createElement("canvas");
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0);
        blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.92));
      }
      if (!blob) throw new Error(t("cam.failed"));
      onPhoto(new File([blob], `photo-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" }));
      setFlash(true); setTimeout(() => setFlash(false), 150);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };

  return (
    <div className="mk-camera" role="dialog" aria-label={t("cam.title")}>
      <video ref={video} className={flash ? "mk-camera__video is-flash" : "mk-camera__video"} playsInline muted />
      <div className="mk-toolbar">
        <button type="button" className="mk-button" disabled={busy || !stream.current || left === 0} onClick={() => void take()}>{t("cam.take")}</button>
        {cams.length > 1 && (
          <select className="mk-select" value={cam} onChange={(e) => setCam(e.target.value)} aria-label={t("cam.which")}>
            {cams.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || t("cam.n", { n: i + 1 })}</option>)}
          </select>
        )}
        <button type="button" className="mk-button mk-button--ghost" onClick={() => { stop(); onClose(); }}>{t("cam.done")}</button>
        {size && <span className="mk-muted">{size}</span>}
      </div>
      {error && <p className="mk-error" role="alert">{error}</p>}
    </div>
  );
}
