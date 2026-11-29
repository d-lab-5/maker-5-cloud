import * as React from "react";
import { mcpConnectorUrl } from "../lib/about";
import { useT } from "../lib/i18n";
import { MCP_SCOPE } from "../lib/mcpScope";

/**
 * Connecting claude.ai (ADR-0025 in maker-5-shared), in Settings.
 *
 * Nothing here can add the connector for a person: claude.ai has no link or
 * API that does, and the person signs in themselves. What it can do is make
 * that one step short. The server answers claude.ai's registration, so the
 * person pastes one URL, signs in with their maker5 account, and claude.ai
 * then acts as them: it reads what they read, and what it adds waits for
 * them on the site.
 */

const SKILL = "maker5-supplier-mail";

export const ClaudeConnector: React.FC = () => {
  const { t } = useT();
  const url = mcpConnectorUrl();
  const [copied, setCopied] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // the URL is on screen to select by hand
    }
  }

  return (
    <section className="mk-panel">
      <h2 className="mk-panel__title">{t("cl.title")}</h2>
      <p className="mk-panel__hint">{t("cl.hint")}</p>
      {!url ? (
        <p className="mk-muted">{t("cl.none")}</p>
      ) : (
        <>
          <ol className="mk-connect">
            <li>
              {t("cl.step1")}
              <div className="mk-copyline">
                <code>{url}</code>{" "}
                <button type="button" className="mk-button mk-button--ghost" onClick={() => void copy()}>
                  {copied ? t("cl.copied") : t("cl.copy")}
                </button>
              </div>
            </li>
            <li>
              {t("cl.step2")}{" "}
              <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener noreferrer">claude.ai</a>
            </li>
            <li>
              {t("cl.step3")}{" "}
              <a href={`/skills/${SKILL}.zip`} download>{SKILL}.zip</a>
            </li>
            <li>{t("cl.step4")}</li>
          </ol>
          <p className="mk-panel__hint">{t("cl.team")}</p>
          <p>
            <button type="button" className="mk-linkbutton" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? t("cl.tools.hide") : t("cl.tools")}
            </button>
          </p>
          {open && (
            <table className="mk-table">
              <tbody>
                {MCP_SCOPE.map((g) => (
                  <React.Fragment key={g.group}>
                    <tr><th colSpan={2}>{g.group}</th></tr>
                    {g.tools.map((x) => (
                      <tr key={x.name}>
                        <td><code>{x.name}</code></td>
                        <td>{x.what}{x.writes ? <span className="mk-muted"> · {t("cl.waits")}</span> : null}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
};
