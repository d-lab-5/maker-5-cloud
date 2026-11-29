import * as React from "react";
import { useT } from "../lib/i18n";

/**
 * The way back from a subscreen (the house rule: every subscreen has one).
 * Back to where the person came from on this site, else to the parent: a page
 * opened from a scanned QR has no history here, but still a way out.
 */
export function Back({ parent, label }: { parent: string; label?: string }) {
  const { t } = useT();
  const go = (e: React.MouseEvent) => {
    let ours = false;
    try { ours = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin; } catch { /* none */ }
    if (ours && window.history.length > 1) { e.preventDefault(); window.history.back(); }
  };
  return <nav className="mk-back mk-noprint"><a href={parent} onClick={go}>← {label ?? t("nav.back")}</a></nav>;
}
