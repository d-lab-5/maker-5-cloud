// The edge side of the stock (ADR-0010 in maker-5-shared). An edge works for
// the one workspace it was linked to: it reads the catalogue and units, and
// reserves, releases and returns parts for that workspace's products. It
// never edits the catalogue, receives stock or mints codes: a person does,
// on the site. Every step is logged as edge:<id>.
//
// The intake (ADR-0022) is the exception, for the person at the edge: its
// agent describes what was scanned at the shelf, and the person checks an
// item in from the edge's page (the agent cannot: that call is not in the
// chat's allowed list). Checking in makes the article and receives its
// stock, so it is an admin's: the edge checks in only while the person who
// linked it is an admin of its organisation with two-step sign-in, asked of
// Cognito at each check-in (functions/edge-shared/linkedAdmin.ts). An
// article's connectors (ADR-0029) are set under the same rule.
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { extractBearer, json, parseJsonBody, versionGate } from "../edge-shared/http";
import { verifyDeviceToken } from "../edge-shared/registry";
import { linkedAdmin } from "../edge-shared/linkedAdmin";
import * as st from "../materials-shared/store";
import { checkLab } from "../materials-shared/labs";

type Body = { q?: string; category?: string; id?: string; code?: string; spaceId?: string; articleId?: string;
  qty?: number; unitId?: string; note?: string; articles?: unknown; status?: string; suggestion?: Record<string, unknown>; ref?: string;
  ownerId?: string; pictureId?: string; type?: string; size?: number; placeId?: string; connector?: string; connectors?: unknown;
  view?: unknown; twin?: unknown; sentAt?: string; serial?: string };

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const tooOld = versionGate(event);
  if (tooOld) return tooOld;
  const verified = await verifyDeviceToken(extractBearer(event));
  if (!verified.ok) {
    return verified.reason === "revoked" ? json(410, { error: "revoked" }) : json(401, { error: "invalid_token" });
  }
  const tenant = verified.row.tenant_id;
  if (!tenant) return json(403, { error: "no_tenant", message: "this edge belongs to no tenant yet; link it again" });
  const actor: st.Actor = {
    by: `edge:${verified.row.edge_id}`,
    tenants: new Set([tenant]),
    admin: () => false,
    usesSpace: (v) => v.tenantId === tenant,
  };
  const b = parseJsonBody<Body>(event) || {};
  const route = event.rawPath.replace(/^.*\/materials\//, "");
  try {
    switch (route) {
      case "list": return json(200, { articles: await st.listArticles(actor, tenant, b.q ?? "", b.category ?? "", b.connector ?? "") });
      case "get": return json(200, await st.article(actor, tenant, String(b.id ?? "")));
      case "categories": return json(200, { categories: await st.categories(actor, tenant) });
      case "idle": return json(200, { parts: await st.idle(actor, tenant, b.category ?? "") });
      case "unit": return json(200, await st.unit(actor, tenant, String(b.id ?? "")));
      case "resolve": return json(200, await st.resolve(actor, String(b.code ?? "")));
      case "product": return json(200, await st.spaceMaterials(actor, String(b.spaceId ?? "")));
      // boxes, read only: the bench asks where a part is and where its files are
      case "boxes": return json(200, { boxes: await st.listBoxes(actor, tenant, String(b.q ?? ""), String(b.spaceId ?? "")) });
      case "box": {
        const { box, ...rest } = await st.box(actor, tenant, String(b.id ?? ""));
        return json(200, { ...rest, box: { ...box, files: (box.files ?? []).map(({ id, name, kind, size }) => ({ id, name, kind, size })) } });
      }
      // a BOM import proposes the articles it needs; an admin accepts them (ADR-0014)
      case "propose": return json(200, await st.proposeArticles(actor, tenant, b.articles));
      case "orders/list": return json(200, { lines: await st.ordersList(actor, tenant, b.status === undefined ? "open" : String(b.status)) });
      case "orders/add": return json(200, await st.ordersAdd(actor, tenant, b));
      // a supplier's documents onto the parts they concern (ADR-0024)
      case "docs/upload": return json(200, await st.docUpload(actor, tenant, b));
      case "docs/attach": return json(200, await st.docAttach(actor, tenant, b));
      case "article/ref": return json(200, await st.articleRef(actor, tenant, String(b.articleId ?? ""), String(b.ref ?? "")));
      // The edge's chat takes in what is plugged in over USB (ADR-0033): it makes or corrects the
      // article, writes its datasheet, and opens an intake item it then checks in. Each change
      // waits for the person's Confirm on the edge; the cloud takes the article and datasheet
      // writes only while the person who linked the edge is an admin, as check-in.
      case "intake/ask": return json(200, await st.intakeAsk(actor, tenant, b));
      // Kept in step with DigitalHome.Cloud (maker-5-shared ADR-0037, darkfactory ADR 0023): a DHC
      // organisation links this tenant like an edge and, every 15 minutes, reads the articles with
      // `sync` on that changed here, and writes back the ones that changed there. Writing is an
      // admin's, as article/save: the person who linked it must be one, with two-step sign-in.
      case "sync/list": return json(200, { articles: await st.syncedArticles(actor, tenant, "dhc") });
      case "sync/unit": return json(200, { unit: await st.findUnitBySerial(actor, tenant, String(b.articleId ?? ""), String(b.serial ?? "")) });
      case "sync/apply": case "sync/mark": {
        if (!(await linkedAdmin(verified.row.linked_by_cognito_sub, tenant))) {
          throw new st.Refused("Only the organisation's admins keep articles in step with DigitalHome.Cloud, with two-step sign-in: the person who linked it is not one.");
        }
        const admin: st.Actor = { ...actor, admin: (t) => t === tenant };
        if (route === "sync/apply") return json(200, await st.applyTwin(admin, tenant, "dhc", (b.view ?? {}) as never));
        const t = (b.twin ?? {}) as { id?: string; url?: string };
        return json(200, await st.markSynced(admin, tenant, String(b.id ?? ""), { system: "dhc", id: String(t.id ?? ""), url: t.url }, String(b.sentAt ?? "")));
      }
      case "article/save": case "article/sheet": case "article/sheetMd": {
        if (!(await linkedAdmin(verified.row.linked_by_cognito_sub, tenant))) {
          throw new st.Refused("Only the organisation's admins edit articles and their datasheets, with two-step sign-in: the person who linked this edge is not one.");
        }
        const admin: st.Actor = { ...actor, admin: (t) => t === tenant };
        const x = b as Record<string, unknown>;
        if (route === "article/save") {
          await checkLab(tenant, [(x.article as Record<string, unknown> | undefined)?.category]);
          return json(200, await st.saveArticle(admin, tenant, (x.article ?? {}) as Record<string, unknown>));
        }
        if (route === "article/sheet") return json(200, await st.saveDatasheet(admin, tenant, String(b.articleId ?? ""), x.ttl));
        return json(200, await st.saveSheetMd(admin, tenant, String(b.articleId ?? ""), x.md));
      }
      // a picture of an article or a unit, from a photo the person gave the edge (its AI)
      case "picture/upload": return json(200, await st.pictureUpload(actor, tenant, String(b.ownerId ?? ""), b));
      case "picture/done": return json(200, await st.pictureDone(actor, tenant, String(b.ownerId ?? ""), String(b.pictureId ?? ""), String(b.type ?? ""), "edge"));
      case "intake/list": return json(200, { items: await st.intakeList(actor, tenant, String(b.status ?? "")) });
      case "intake/get": return json(200, await st.intakeGet(actor, tenant, String(b.id ?? "")));
      case "intake/describe": return json(200, await st.intakeDescribe(actor, tenant, String(b.id ?? ""), b.suggestion ?? {}));
      case "intake/checkin": {
        if (!(await linkedAdmin(verified.row.linked_by_cognito_sub, tenant))) {
          throw new st.Refused("Only the organisation's admins check in, with two-step sign-in: the person who linked this edge is not one.");
        }
        return json(200, await st.intakeCheckIn({ ...actor, admin: (t) => t === tenant }, tenant, String(b.id ?? ""), b.suggestion, b.placeId));
      }
      // an article's connectors (ADR-0029): an admin's, as check-in is
      case "article/connectors": {
        if (!(await linkedAdmin(verified.row.linked_by_cognito_sub, tenant))) {
          throw new st.Refused("Only the organisation's admins set connectors, with two-step sign-in: the person who linked this edge is not one.");
        }
        return json(200, await st.articleConnectors({ ...actor, admin: (t) => t === tenant }, tenant, String(b.articleId ?? ""), b.connectors));
      }
      case "intake/drop": return json(200, await st.intakeDrop(actor, tenant, String(b.id ?? "")));
      case "reserve": case "release": case "return":
        return json(200, await st.step(actor, route, String(b.spaceId ?? ""), String(b.articleId ?? ""), b));
      default: return json(404, { error: "not_found" });
    }
  } catch (err) {
    if (err instanceof st.Refused || err instanceof st.BadCode) return json(422, { error: "refused", message: err.message });
    console.error("edgeMaterials failed", { edge: verified.row.edge_id, err });
    return json(500, { error: "server_error" });
  }
};
