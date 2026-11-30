import * as React from "react";
import { connectorName } from "@dlab5/maker-5-core";
import * as m from "../lib/materials";
import { useT } from "../lib/i18n";
import { ConnectorFace } from "./ConnectorFace";

/** An article's connectors in its details (ADR-0029): each drawn, plug or socket, how many; an admin picks them on /connectors/. */
export function ArticleConnectors({ tenantId, articleId, connectors, admin }: {
  tenantId: string; articleId: string; connectors?: m.PickedConnector[]; admin: boolean;
}) {
  const { t, lang } = useT();
  const list = connectors ?? [];
  const pick = `/connectors/?w=${tenantId}&pick=${articleId}`;
  return (
    <div className="mk-conns">
      <h3 className="mk-panel__sub">{t("cn.title")}</h3>
      {list.length ? (
        <ul className="mk-conns__list">
          {list.map((x) => (
            <li key={`${x.c}:${x.side ?? ""}`}>
              <a href={`/materials/?w=${tenantId}&conn=${x.c}`} title={t("cn.others")}>
                <ConnectorFace code={x.c} height={40} scale={false} title={connectorName(x.c, lang)} /></a>
              <span>{x.n && x.n > 1 ? `${x.n} × ` : ""}{connectorName(x.c, lang)}
                {x.side && <span className="mk-muted"> · {t(`cn.${x.side}`)}</span>}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mk-muted">{t("cn.none")}</p>}
      {admin && <a className="mk-button mk-button--ghost mk-noprint" href={pick}>{t("cn.pick")}</a>}
    </div>
  );
}
