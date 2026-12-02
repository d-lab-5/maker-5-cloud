import * as React from "react";
import { useT } from "../lib/i18n";

/**
 * An id as it is written (a-…, u-…), with a button that copies it: the
 * article number a person gives the edge's chat or claude.ai. The click
 * stays here, so a row it sits in does not open.
 */
export function CopyId({ id, label }: { id: string; label?: string }) {
  const { t } = useT();
  const [done, setDone] = React.useState(false);
  const copy = (e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(id).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1500); }, () => undefined);
  };
  return (
    <span className="mk-copyid" onClick={(e) => e.stopPropagation()}>
      <code className="mk-id" title={label ?? t("mt.id")}>{id}</code>
      <button type="button" className="mk-copyid__btn" onClick={copy} aria-label={t("mt.id.copy", { id })} title={t("mt.id.copy", { id })}>
        {done ? "✓" : "⧉"}
      </button>
    </span>
  );
}
