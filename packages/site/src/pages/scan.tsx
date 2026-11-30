import * as React from "react";
import type { HeadFC } from "gatsby";
import { Shell } from "../components/Shell";
import { CameraScanner, NfcReader } from "../components/Scanner";
import { Intake } from "../components/Intake";
import { Nest } from "../components/Nest";
import { TakeOut } from "../components/TakeOut";
import { LinkTo } from "../components/LinkTo";
import { Ask } from "../components/Ask";
import { PhoneHandoff, useComputer } from "../components/PhoneHandoff";
import { cardHref } from "../lib/materials";
import { useT } from "../lib/i18n";

/**
 * Scan a code on the bench (ADR-0009 in maker-5-shared): our labels and
 * tags, an EAN on a box, a manufacturer's QR, an NFC tag. Whatever it reads
 * opens the card for it (/t/), which also offers to bind a code nobody
 * knows yet. A code can be typed, too: a scanner gun types and ends with Enter.
 *
 * Put in (?mode=nest, ADR-0027): the place first, then thing after thing into
 * it, until Stop. Take out (?mode=out): thing after thing out of what it is in.
 *
 * Intake (?mode=intake, ADR-0022): the shelf or box first, then label after
 * label into it, each with a photo and a note if wanted, for the edge's agent
 * to describe and a person to check in.
 *
 * What is this? (?mode=ask, ADR-0028): photos of a thing nobody has named,
 * for claude.ai or the edge to identify and an admin to check in. On a
 * computer it works here at once: the photos are files.
 *
 * On a computer the page leads with a QR for the phone (PhoneHandoff), and
 * this computer's camera waits behind a button.
 */
const ScanPage: React.FC = () => {
  const { t } = useT();
  const [typed, setTyped] = React.useState("");
  type Mode = "look" | "nest" | "out" | "link" | "intake" | "ask";
  const [mode, setMode] = React.useState<Mode>("look");
  React.useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("mode");
    if (v === "intake" || v === "nest" || v === "out" || v === "link" || v === "ask") setMode(v);
  }, []);
  const choose = (x: Mode) => {
    setMode(x);
    window.history.replaceState(null, "", x === "look" ? window.location.pathname : `?mode=${x}`);
  };
  const open = (raw: string) => window.location.assign(cardHref(raw.trim()));
  const computer = useComputer();
  const [here, setHere] = React.useState(false);
  return (
    <Shell active="scan" title={t("sc.title")}>
      <div className="mk-pagehead"><h1>{t("sc.title")}</h1>
        <div className="mk-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "look"} className={`mk-seg__option${mode === "look" ? " mk-seg__option--on" : ""}`} onClick={() => choose("look")}>{t("sc.look")}</button>
          <button type="button" role="tab" aria-selected={mode === "nest"} className={`mk-seg__option${mode === "nest" ? " mk-seg__option--on" : ""}`} onClick={() => choose("nest")}>{t("sc.nest")}</button>
          <button type="button" role="tab" aria-selected={mode === "out"} className={`mk-seg__option${mode === "out" ? " mk-seg__option--on" : ""}`} onClick={() => choose("out")}>{t("un.takeout")}</button>
          <button type="button" role="tab" aria-selected={mode === "link"} className={`mk-seg__option${mode === "link" ? " mk-seg__option--on" : ""}`} onClick={() => choose("link")}>{t("sc.link")}</button>
          <button type="button" role="tab" aria-selected={mode === "ask"} className={`mk-seg__option${mode === "ask" ? " mk-seg__option--on" : ""}`} onClick={() => choose("ask")}>{t("ask.tab")}</button>
          <button type="button" role="tab" aria-selected={mode === "intake"} className={`mk-seg__option${mode === "intake" ? " mk-seg__option--on" : ""}`} onClick={() => choose("intake")}>{t("sc.intake")}</button>
        </div>
      </div>
      {computer && mode !== "ask" && <PhoneHandoff key={mode} path={mode === "look" ? "/scan/" : `/scan/?mode=${mode}`} />}
      {mode === "ask" ? <Ask /> : computer && !here ? (
        <button type="button" className="mk-button mk-button--ghost" onClick={() => setHere(true)}>{t("ph.here")}</button>
      ) : mode === "intake" ? <Intake /> : mode === "nest" ? <Nest /> : mode === "out" ? <TakeOut /> : mode === "link" ? <LinkTo /> : <div className="mk-card">
        <p className="mk-panel__hint">{t("sc.hint")}</p>
        <CameraScanner onFound={(raw) => open(raw)} />
        <NfcReader onFound={(raw) => open(raw)} />
        <form className="mk-form" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) open(typed); }}>
          <input className="mk-input" autoFocus placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
            aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
          <button type="submit" className="mk-button mk-button--ghost" disabled={!typed.trim()}>{t("sc.open")}</button>
        </form>
      </div>}
    </Shell>
  );
};

export default ScanPage;
export const Head: HeadFC = () => <title>Scan · maker5.cloud</title>;
