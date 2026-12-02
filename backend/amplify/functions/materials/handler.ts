// materials (AppSync): `materials(op, args)` reads, `changeMaterials(op,
// args)` writes. One query and one mutation with an operation name, so the
// site and the edge speak the same small set of operations (store.ts) and the
// schema does not grow a field per verb.
//
// Who may do what (store.ts asks the Actor):
//   reads                                 anyone in the workspace (its admins, or a reader of one of its products)
//   reserve, release, consume, return     a reader of that product, or a workspace admin
//   move, install, flash, bind a code     anyone in the workspace (for a unit with a product: its readers)
//   the catalogue, receive, adjust,
//   retire, mint and unbind codes,
//   delete a box                          the organisation's admins, with two-step sign-in
//   boxes: make, move, check in and out,
//   links and files                       anyone in the organisation
//   the intake (ADR-0022): capture,
//   describe, drop                        anyone in the organisation
//   the intake: check in                  the organisation's admins, with two-step sign-in

import type { AppSyncIdentityCognito, AppSyncResolverEvent } from "aws-lambda";
import { claimsOf, tenantsOf } from "../shared/claims";
import { MfaRequired, emailOf, requireMfa } from "../shared/mfa";
import { canRead, isAdminOf, readableSpaces } from "../shared/spaces";
import * as st from "../materials-shared/store";
import { checkLab, labsOf } from "../materials-shared/labs";
import { templateFor } from "@dlab5/inventory/templates";
import type { Step } from "../materials-shared/stock";
import { clientKindOf } from "../shared/clientName";

type Args = { op?: string; args?: string | Record<string, unknown> };

const ADMIN_OPS = new Set(["saveArticle", "acceptArticle", "dropProposed", "deleteArticle", "deleteUnit", "receive", "adjust", "retire", "mintCodes", "makeBoxes", "unbindCode", "deleteBox", "intakeCheckIn", "orderCheckIn", "saveDatasheet", "acceptDatasheet", "dropDatasheet", "articleConnectors", "saveSheetMd", "duplicateArticle"]);

/**
 * What claude.ai may do through the MCP server (ADR-0025 in maker-5-shared):
 * read, check a supplier's order, expect its lines, propose articles, and put
 * a shop's number on one. Everything else a person does on the site; a
 * maker5-claude token asking for it is refused here, whatever the tools do.
 */
export const CHAT_OPS = new Set(["workspaces", "articles", "article", "unit", "resolve", "boxes", "box", "orders",
  "checkOrder", "ordersAdd", "propose", "articleRef", "proposeDatasheet", "sheetTemplate",
  // "What is this?" (ADR-0028): claude.ai looks at the intake and says what a thing is; a person checks it in
  "intake", "intakeGet", "intakeDescribe",
  // connectors (ADR-0029): still an admin's, with two-step sign-in (ADMIN_OPS), from the site or a chat
  "articleConnectors",
  // link to (ADR-0030): a member says this power supply powers that PC, from the site or a chat
  "linkUnit", "unlinkUnit"]);

export const handler = async (event: AppSyncResolverEvent<Args>) => {
  const { groups, userPoolId, username } = claimsOf(event.identity);
  if (!userPoolId) throw new Error("Unauthenticated");
  const claims = (event.identity as AppSyncIdentityCognito | undefined)?.claims ?? {};
  const op = String(event.arguments.op ?? "");
  const raw = event.arguments.args;
  const a: Record<string, any> = typeof raw === "string" ? JSON.parse(raw || "{}") : raw ?? {};   // eslint-disable-line @typescript-eslint/no-explicit-any
  const spaces = await readableSpaces(groups);
  const actor: st.Actor = {
    by: String(claims.email ?? username ?? "?"),
    tenants: new Set([...tenantsOf(groups), ...spaces.map((v) => v.tenantId)]),
    admin: (t) => isAdminOf(groups, t),
    usesSpace: (v) => canRead(groups, v),
  };
  const t = String(a.tenantId ?? "");
  // fails closed (audit 2026-11-30, M-1): a client that cannot be told gets only what the chat may do
  const client = await clientKindOf(event.identity);
  const chat = client === "chat";
  if (client === "unknown" && !CHAT_OPS.has(op)) throw new Error("Which app this comes from could not be told just now. Try again in a moment.");
  if (chat && !CHAT_OPS.has(op)) throw new Error("That is done on the site, not from a chat.");
  if (chat) actor.by = `claude.ai:${claims.email ?? (username && (await emailOf(userPoolId, username))) ?? actor.by}`;
  try {
    if (ADMIN_OPS.has(op) || (op === "changeUnit" && a.retire)) await requireMfa(userPoolId, username);
    switch (op) {
      // reads
      case "workspaces": {
        // ADR-0034: each organisation's kind of lab, for the categories it offers
        const labs = await labsOf([...actor.tenants]);
        return [...actor.tenants].map((id) => ({
          id, name: spaces.find((v) => v.tenantId === id)?.tenantName ?? id, admin: actor.admin(id), lab: labs[id],
        }));
      }
      case "articles": return await st.listArticles(actor, t, String(a.q ?? ""), String(a.category ?? ""), String(a.connector ?? ""));
      case "articleConnectors": return await st.articleConnectors(actor, t, String(a.articleId ?? ""), a.connectors);
      case "article": return await st.article(actor, t, String(a.id));
      case "unit": return await st.unit(actor, t, String(a.id));
      case "resolve": return await st.resolve(actor, String(a.code ?? ""));
      case "spaceMaterials": return await st.spaceMaterials(actor, String(a.spaceId));
      // the catalogue
      case "saveArticle": await checkLab(t, [a.article?.category]); return await st.saveArticle(actor, t, a.article ?? {});
      case "acceptArticle": return await st.acceptArticle(actor, t, String(a.id));
      case "dropProposed": return await st.dropProposed(actor, t, String(a.id));
      case "deleteArticle": return await st.deleteArticle(actor, t, String(a.id));
      case "deleteUnit": return await st.deleteUnit(actor, t, String(a.id), a.note);
      case "receive": return await st.receive(actor, t, String(a.articleId), a);
      case "adjust": return await st.adjust(actor, t, String(a.articleId), Number(a.onHand), a.note);
      // a product takes from stock
      case "reserve": case "release": case "consume": case "return":
        return await st.step(actor, op as Step, String(a.spaceId), String(a.articleId), a);
      // units
      case "changeUnit": return await st.changeUnit(actor, t, String(a.unitId), a);
      case "linkUnit": return await st.linkUnit(actor, t, String(a.from), a.rel, String(a.to), a.note === undefined ? undefined : String(a.note));
      case "unlinkUnit": return await st.unlinkUnit(actor, t, String(a.from), a.rel, String(a.to));
      // codes
      case "mintCodes": return await st.mintCodes(actor, t, Number(a.n), a.family === "dhc" ? "dhc" : "m5");
      case "bindCode": return await st.bindCode(actor, t, String(a.code), String(a.kind), String(a.id));
      case "unbindCode": return await st.unbindCode(actor, t, String(a.code));
      // boxes (ADR-0011): anyone in the organisation; deleting one is an admin's
      case "boxes": return await st.listBoxes(actor, t, String(a.q ?? ""), String(a.spaceId ?? ""));
      case "box": return await st.box(actor, t, String(a.id));
      case "saveBox": return await st.saveBox(actor, t, a.box ?? {});
      // orders (ADR-0023): expected until the intake checks them in; anyone in the organisation
      case "orders": return await st.ordersList(actor, t, a.status === undefined ? "open" : String(a.status));
      case "ordersAdd": return await st.ordersAdd(actor, t, a);
      case "checkOrder": return await st.checkOrder(actor, t, a);
      // from a chat (ADR-0025): articles proposed for an admin to accept, a shop's number on an article
      case "propose": await checkLab(t, Array.isArray(a.articles) ? a.articles.map((x: { category?: unknown }) => x?.category) : []); return await st.proposeArticles(actor, t, a.articles);
      case "articleRef": return await st.articleRef(actor, t, String(a.articleId ?? ""), String(a.ref ?? ""));
      case "saveDatasheet": return await st.saveDatasheet(actor, t, String(a.articleId ?? ""), a.ttl);
      case "proposeDatasheet": return await st.proposeDatasheet(actor, t, String(a.articleId ?? ""), a.ttl);
      case "acceptDatasheet": return await st.acceptDatasheet(actor, t, String(a.articleId ?? ""));
      case "dropDatasheet": return await st.dropDatasheet(actor, t, String(a.articleId ?? ""));
      case "orderCheckIn": return await st.orderCheckIn(actor, t, a);
      case "orderDrop": return await st.orderDrop(actor, t, String(a.id));
      // a part's documents (ADR-0024): anyone in the organisation
      case "articleFileUrl": return await st.articleFileUrl(actor, t, String(a.articleId), String(a.fileId));
      // a document uploaded on the site (a datasheet PDF): the same store as the edge's mail documents
      case "articleDocUpload": return await st.docUpload(actor, t, a);
      case "articleDocAttach": return await st.docAttach(actor, t, { ...a, articleIds: [String(a.articleId)], orderLineIds: [] });
      case "saveSheetMd": return await st.saveSheetMd(actor, t, String(a.articleId ?? ""), a.md);
      case "duplicateArticle": return await st.duplicateArticle(actor, t, String(a.id ?? ""));
      // a datasheet's form (ADR-0031): for a category, or for an article's category
      case "sheetTemplate": {
        const category = a.articleId ? (await st.article(actor, t, String(a.articleId))).article.category : String(a.category ?? "other");
        return { category, fields: templateFor(category) };
      }
      case "pictureUpload": return await st.pictureUpload(actor, t, String(a.ownerId), a);
      case "pictureDone": return await st.pictureDone(actor, t, String(a.ownerId), String(a.pictureId), String(a.type));
      case "pictureRemove": return await st.pictureRemove(actor, t, String(a.ownerId), String(a.pictureId));
      case "articleFileRemove": return await st.articleFileRemove(actor, t, String(a.articleId), String(a.fileId));
      case "makeBoxes": return await st.makeBoxes(actor, t, a);
      case "moveBox": return await st.moveBox(actor, t, String(a.id), a);
      case "deleteBox": return await st.deleteBox(actor, t, String(a.id));
      case "checkIn": return await st.checkIn(actor, t, String(a.boxId), a);
      // the intake (ADR-0022): scanned at the shelf, described, checked in; anyone in the organisation
      case "intake": return await st.intakeList(actor, t, String(a.status ?? ""));
      case "intakeGet": return await st.intakeGet(actor, t, String(a.id));
      case "intakeAdd": return await st.intakeAdd(actor, t, a);
      case "intakePhoto": return await st.intakePhoto(actor, t, String(a.id), a);
      case "intakePhotoDone": return await st.intakePhotoDone(actor, t, String(a.id), String(a.photoId), String(a.type));
      case "intakeDescribe": return await st.intakeDescribe(actor, t, String(a.id), a.suggestion ?? {});
      case "intakeDrop": return await st.intakeDrop(actor, t, String(a.id));
      case "intakeCheckIn": return await st.intakeCheckIn(actor, t, String(a.id), a.suggestion, a.placeId);
      case "intakeAsk": return await st.intakeAsk(actor, t, a);
      case "moveStock": return await st.moveStock(actor, t, String(a.articleId ?? ""), a);
      case "checkOut": return await st.checkOut(actor, t, String(a.boxId), a);
      case "addLink": return await st.addLink(actor, t, String(a.boxId), a.link ?? {});
      case "removeLink": return await st.removeLink(actor, t, String(a.boxId), String(a.linkId));
      case "uploadFile": return await st.uploadFile(actor, t, String(a.boxId), a);
      case "fileUploaded": return await st.fileUploaded(actor, t, String(a.boxId), a);
      case "fileUrl": return await st.fileUrl(actor, t, String(a.boxId), String(a.fileId));
      case "removeFile": return await st.removeFile(actor, t, String(a.boxId), String(a.fileId));
      default: throw new st.Refused(`No operation ${op}.`);
    }
  } catch (err) {
    if (err instanceof st.Refused || err instanceof st.BadCode || err instanceof MfaRequired) throw new Error(err.message);
    console.error("materials failed", { op, err });
    throw new Error("That did not work. Try again, or tell an operator.");
  }
};
