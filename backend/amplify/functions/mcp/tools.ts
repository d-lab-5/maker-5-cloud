import { CATEGORY_LIST } from "../materials-shared/categories.generated";
import { INTAKE as INTAKE_ID, WHAT } from "../materials-shared/intake";
import { CURRENCIES, MAX_LINES } from "../materials-shared/orders";
import { ARTICLE, MAX_PROPOSE, ORDER_NUMBER } from "../materials-shared/stock";
import { SKILL_FILES } from "./skills.generated";
import { LABEL_TOOLS } from "./labelTools";
import { CONNECTOR_LIST } from "../materials-shared/connectors.generated";
import { MAX_CONNECTORS, SIDES } from "../materials-shared/connectors";

/**
 * What claude.ai may do through the MCP server (ADR-0025 in maker-5-shared):
 * read the organisation's stock, check a supplier's order against it, and
 * write three things only, each waiting for a person: order lines as
 * EXPECTED, articles as PROPOSED, and a shop's number on an article.
 *
 * Every call goes to AppSync with the PERSON'S OWN access token (`Port`), so
 * every rule that holds on the site holds here: an organisation they are not
 * in is "no such organisation", and the server has no rights of its own.
 * Receiving stock, accepting an article, checking in, deleting and the
 * catalogue are not tools, and the materials function refuses this client
 * for them besides (CHAT_OPS in functions/materials/handler.ts).
 */

export interface Port {
  /** One GraphQL call to AppSync as the person. Throws with AppSync's message. */
  gql<T = Record<string, unknown>>(query: string, variables?: Record<string, unknown>): Promise<T>;
  /** The person's email and the name to greet them by ("maker5 hello"). */
  person(): Promise<{ email?: string; name?: string }>;
  /** The site, for links back: `https://maker5.cloud/`. */
  site: string;
  /** An intake photo by its signed link, as base64 (ADR-0028); null when it can't be read. */
  image?(url: string): Promise<{ data: string; mimeType: string } | null>;
}

/** A tool's answer that carries pictures for the model to look at, besides the JSON. */
export class WithImages {
  constructor(readonly value: unknown, readonly images: { data: string; mimeType: string }[]) {}
}

export class ToolRefused extends Error {}

const UNIT_ID = /^u-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;

/** Base64 characters of pictures in one answer: under the Function URL's 6 MB with room for the JSON. */
export const IMAGE_BUDGET = 4_500_000;

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  run(args: Record<string, unknown>, port: Port): Promise<unknown>;
}

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const READ = { readOnlyHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const TENANT = /^t-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
const organisationArg = {
  organisation: {
    type: "string",
    description: "The organisation's id (t-…), as `organisations` lists them. May be left out when the person has only one.",
  },
};
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

/* -- AppSync, as the person --------------------------------------------------- */

const READ_QUERY = "query M($op: String!, $args: AWSJSON) { materials(op: $op, args: $args) }";
const WRITE_QUERY = "mutation C($op: String!, $args: AWSJSON) { changeMaterials(op: $op, args: $args) }";

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

async function readOp<T = unknown>(port: Port, op: string, args: Record<string, unknown> = {}): Promise<T> {
  const got = await port.gql<{ materials: unknown }>(READ_QUERY, { op, args: JSON.stringify(args) });
  return parse(got.materials) as T;
}

async function writeOp<T = unknown>(port: Port, op: string, args: Record<string, unknown>): Promise<T> {
  const got = await port.gql<{ changeMaterials: unknown }>(WRITE_QUERY, { op, args: JSON.stringify(args) });
  return parse(got.changeMaterials) as T;
}

interface Org { id: string; name: string; admin: boolean; lab?: string }

async function organisations(port: Port): Promise<Org[]> {
  return (await readOp<Org[]>(port, "workspaces")) ?? [];
}

/** The organisation a call is about: the one named, or the only one there is. */
async function organisationOf(args: Record<string, unknown>, port: Port): Promise<string> {
  const named = typeof args.organisation === "string" && args.organisation ? args.organisation : undefined;
  if (named && !TENANT.test(named)) throw new ToolRefused("Name an organisation by its id, t-…, as `organisations` lists them.");
  const all = await organisations(port);
  if (named) {
    if (!all.some((o) => o.id === named)) throw new ToolRefused("No such organisation, or you are not in it.");
    return named;
  }
  if (all.length === 1) return all[0].id;
  if (!all.length) throw new ToolRefused("You are in no organisation yet. An administrator adds you on the site.");
  throw new ToolRefused(`You are in ${all.length} organisations: name one (organisations lists them).`);
}

const intakeLink = (port: Port, t: string) => `${port.site}materials/?w=${t}&tab=intake`;
const articleLink = (port: Port, t: string, id: string) => `${port.site}materials/?w=${t}&a=${id}`;

/* -- shaping a supplier's order ----------------------------------------------- */

const SUPPLIER = /^[a-z0-9-]{2,40}(\.[a-z0-9-]{2,20}){1,3}$/;

const lineSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title"],
  properties: {
    title: { type: "string", maxLength: 200, description: "The line's title as the shop wrote it, tidied: no marketing, no quantity words." },
    sku: {
      type: "string", maxLength: 40,
      description: "The shop's article number: an ASIN (B0…), ELV's item number. Never the order number, never invented.",
    },
    qty: { type: "integer", minimum: 1, maximum: 100000 },
    unitPrice: { type: "number", minimum: 0 },
    currency: { type: "string", enum: [...CURRENCIES] },
    what: { type: "string", enum: [...WHAT], description: "device: one thing with its own label (a board, a robot, a router); box: a kit or set kept in its box; bulk: loose parts counted." },
    articleId: { type: "string", description: "The article it is, when check_order found it (a-…). Leave out for a new one." },
    article: {
      type: "object",
      additionalProperties: false,
      description: "For a new part: what its article will be. Made when the person checks it in, not before.",
      properties: {
        name: { type: "string", maxLength: 120, description: "Short: the maker's name and model, as on the part." },
        category: { type: "string", description: "A code from catalogue: a sub one where it fits (\"controllers/mcu\")." },
        manufacturer: { type: "string", maxLength: 80 },
        mpn: { type: "string", maxLength: 80, description: "The maker's own part number, only when the mail gives it. Never an order or shop number." },
        family: { type: "string", enum: ["m5", "dhc"], description: "dhc for a smart-home device (devolo, Homematic, Hue, Zigbee…), else m5." },
        unit: { type: "string", enum: ["pcs", "m", "g", "ml", "set"] },
      },
    },
  },
};

const orderSchema = (withLines: Record<string, unknown>) => obj({
  ...organisationArg,
  supplier: { type: "string", description: "The shop by its domain: amazon.de, amazon.fr, elv.de." },
  orderRef: { type: "string", description: "The order's number, as the mail gives it (Amazon: 000-0000000-0000000)." },
  orderedAt: { type: "string", description: "The order's date, YYYY-MM-DD." },
  lines: { type: "array", minItems: 1, maxItems: MAX_LINES, items: withLines },
}, ["supplier", "orderRef", "lines"]);

function orderArgs(args: Record<string, unknown>) {
  const supplier = String(args.supplier ?? "").trim().toLowerCase();
  if (!SUPPLIER.test(supplier)) throw new ToolRefused("Name the shop by its domain, as amazon.de or elv.de.");
  const orderRef = text(args.orderRef, 40);
  if (!orderRef) throw new ToolRefused("Give the order's number, as the mail has it.");
  const lines = Array.isArray(args.lines) ? (args.lines as Record<string, unknown>[]) : [];
  if (!lines.length) throw new ToolRefused("An order has at least one line.");
  if (lines.length > MAX_LINES) throw new ToolRefused(`At most ${MAX_LINES} lines at once.`);
  for (const l of lines) {
    if (!l || typeof l !== "object" || !text(l.title, 200)) throw new ToolRefused("Every line has its title.");
    const sku = text(l.sku, 40);
    if (sku && (sku === orderRef || ORDER_NUMBER.test(sku))) {
      throw new ToolRefused(`${sku} is the order's number, not a shop's article number: leave sku out of that line.`);
    }
    const mpn = text((l.article as Record<string, unknown> | undefined)?.mpn, 80);
    if (mpn && (mpn === orderRef || ORDER_NUMBER.test(mpn))) {
      throw new ToolRefused(`${mpn} is the order's number, not a part number: leave mpn out.`);
    }
    if (l.articleId !== undefined && !ARTICLE.test(String(l.articleId))) throw new ToolRefused("An article is named by its id, a-….");
  }
  const orderedAt = text(args.orderedAt, 10);
  return { supplier, orderRef, ...(orderedAt ? { orderedAt } : {}), lines };
}

/* -- people and skills ---------------------------------------------------------- */

export function firstNameOf(a: { given_name?: string; name?: string; email?: string }): string | undefined {
  const given = a.given_name?.trim();
  if (given) return given;
  const first = a.name?.trim().split(/\s+/)[0];
  if (first) return first;
  const local = a.email?.split("@")[0]?.split(/[._+-]/)[0];
  return local ? local[0].toUpperCase() + local.slice(1) : undefined;
}

/** The claude.ai skills, as `skills/` holds them and the site serves them zipped (ADR-0025). */
export const SKILLS = [
  { name: "maker5-supplier-mail", does: "reads ELV and Amazon order mails in Gmail and brings their parts into the stock, after your yes" },
];

/* -- the tools ------------------------------------------------------------------- */

export const TOOLS: Tool[] = [
  {
    name: "hello",
    title: "Hello",
    description:
      'Call this when the person writes "maker5 hello" or greets maker5. Returns the name to greet them by, ' +
      "their organisations, and what to do next.",
    inputSchema: obj({}),
    annotations: READ,
    run: async (_a, port) => {
      const [me, orgs] = await Promise.all([port.person(), organisations(port)]);
      return {
        name: me.name ?? null,
        organisations: orgs.map(({ id, name }) => ({ id, name })),
        site: port.site,
        next: 'Type "maker5 setup" to add the supplier-mail skill, or ask me to look for your latest ELV or Amazon order.',
      };
    },
  },
  {
    name: "setup",
    title: "Set up maker5 in claude.ai",
    description:
      'Call this when the person writes "maker5 setup". Returns the steps: the skill to download and upload, ' +
      "Gmail to connect, and a first order to try. Walk through them one at a time; nothing here is done for them.",
    inputSchema: obj({}),
    annotations: READ,
    run: async (_a, port) => ({
      steps: [
        {
          step: 1,
          title: "Add the maker5 skill",
          do:
            "Give the person the download link, as a link they click: it downloads in their own browser, so never " +
            "fetch it yourself. If you can create files, also offer the skill as a zip you make here: <name>.zip " +
            "holding the file below at its path, unchanged. Then in claude.ai: Customize, Skills, Upload a skill, " +
            "upload the zip as it is, and switch it on.",
          skills: SKILLS.map((s) => {
            const file = SKILL_FILES.find((f) => f.name === s.name);
            return {
              name: s.name,
              does: s.does,
              download: `${port.site}skills/${s.name}.zip`,
              ...(file ? { file: { path: file.path, content: file.content } } : {}),
            };
          }),
        },
        { step: 2, title: "Connect Gmail", do: "In claude.ai: Settings, Connectors, Gmail. The skill searches it for order mails; it never sends a mail." },
        {
          step: 3,
          title: "Try one order",
          do: 'Ask "bring my latest ELV order into maker5". Check the table, say yes, then check the parts in on the site when they are on the shelf.',
          link: port.site + "materials/",
        },
      ],
    }),
  },
  {
    name: "organisations",
    title: "Organisations",
    description: "The organisations whose stock the person reads, with whether they are an admin of each.",
    inputSchema: obj({}),
    annotations: READ,
    run: async (_a, port) => organisations(port),
  },
  {
    name: "catalogue",
    title: "Catalogue",
    description:
      "The stock's categories: code (\"top\" or \"top/sub\") and label in en, de, fr. Pick a line's category from here; " +
      "a sub one where it fits. Robots are devices, never controllers. An organisation is an electronics lab or a general " +
      "lab (plumbing, woodwork, electrical installation): with organisation given, or when there is only one, only its lab's " +
      "categories are listed, and only those are taken.",
    inputSchema: obj({ ...organisationArg }),
    annotations: READ,
    run: async (args, port) => {
      // ADR-0034: an organisation's lab offers its own categories
      const all = await organisations(port).catch(() => [] as Org[]);
      const named = typeof args.organisation === "string" ? all.find((o) => o.id === args.organisation) : all.length === 1 ? all[0] : undefined;
      const lab = named ? (named.lab === "general" ? "general" : "electronics") : undefined;
      return CATEGORY_LIST.filter((c) => !lab || (c.labs ?? []).includes(lab)).map((c) => ({ code: c.code, label: c.label }));
    },
  },
  {
    name: "stock",
    title: "Stock",
    description:
      "The organisation's articles: id, name, category, maker, part number, shop numbers, on hand, reserved, free. " +
      "Search by words (all must match; a connector's name or alias counts, as \"usb-c\" or \"hohlstecker\"), " +
      "a category code from catalogue (a top one holds its subs), or a connector code (connectors: plug or socket; " +
      "a group as usb, video, audio, ac, dc, pc, net, board, card, ikea holds its connectors).",
    inputSchema: obj({
      ...organisationArg,
      query: { type: "string", maxLength: 100 },
      category: { type: "string", maxLength: 60 },
      connector: { type: "string", maxLength: 40, description: "A connector or group code, as usb-c or dc." },
    }),
    annotations: READ,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const rows = (await readOp<Record<string, unknown>[]>(port, "articles", {
        tenantId: t, q: text(args.query, 100) ?? "", category: text(args.category, 60) ?? "", connector: text(args.connector, 40) ?? "",
      })) ?? [];
      return {
        count: rows.length,
        articles: rows.slice(0, 200).map((a) => ({
          id: a.id, name: a.name, category: a.category, tracking: a.tracking, manufacturer: a.manufacturer,
          ...(a.distributor ? { distributor: a.distributor } : {}), brand: a.manufacturer || a.distributor || undefined, mpn: a.mpn,
          supplierRefs: a.supplierRefs, onHand: a.onHand, reserved: a.reserved, free: a.free, proposed: Boolean(a.proposed),
          ...(a.connectors ? { connectors: a.connectors } : {}),
        })),
        ...(rows.length > 200 ? { note: "The first 200; search with more words to narrow it." } : {}),
      };
    },
  },
  {
    name: "article",
    title: "Article",
    description: "One article: its units (serial, state, where they are), codes, what happened to it, who took it, and " +
      "its datasheet (sheet.ttl, Turtle; sheet.view, the same as a table), or one waiting to be accepted (sheetProposed), " +
      "the datasheet as text for people (article.sheetMd.md, Markdown) and its PDFs (article.files of kind datasheet). " +
      "Its brand is article.manufacturer, else article.distributor (a distributor's own brand).",
    inputSchema: obj({ ...organisationArg, id: { type: "string", description: "The article's id, a-…" } }, ["id"]),
    annotations: READ,
    run: async (args, port) => {
      const id = String(args.id ?? "");
      if (!ARTICLE.test(id)) throw new ToolRefused("An article is named by its id, a-….");
      const t = await organisationOf(args, port);
      return { ...(await readOp<Record<string, unknown>>(port, "article", { tenantId: t, id })), link: articleLink(port, t, id) };
    },
  },
  {
    name: "boxes",
    title: "Boxes",
    description: "The organisation's boxes, cabinets and drawers: name, kind, where it is. Search by words.",
    inputSchema: obj({ ...organisationArg, query: { type: "string", maxLength: 100 } }),
    annotations: READ,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const rows = (await readOp<Record<string, unknown>[]>(port, "boxes", { tenantId: t, q: text(args.query, 100) ?? "" })) ?? [];
      return rows.slice(0, 200).map(({ id, name, kind, location, parentId }) => ({ id, name, kind, location, parentId }));
    },
  },
  {
    name: "resolve_code",
    title: "Resolve a code",
    description: "What a code points at: one of our labels, an EAN/GTIN, a serial number. Returns its status and id.",
    inputSchema: obj({ code: { type: "string", maxLength: 200 } }, ["code"]),
    annotations: READ,
    run: async (args, port) => {
      const code = text(args.code, 200);
      if (!code) throw new ToolRefused("Give the code.");
      return readOp(port, "resolve", { code });
    },
  },
  {
    name: "link_units",
    title: "Link two units",
    description:
      "Only after the person saw it and said yes. Says how one thing serves another without being inside it (ADR-0030): " +
      "powers (this power supply powers that PC, a PoE switch an access point), connects (this HDMI cable connects that " +
      "TV), serves (a remote, a dock). Both are units (u-…), found with stock and article, or resolve_code on their labels. " +
      "The answer says whether their connectors plug together, when both articles list them. unlink: true undoes a link.",
    inputSchema: obj({
      ...organisationArg,
      from: { type: "string", description: "The unit that serves, u-…" },
      rel: { type: "string", enum: ["powers", "connects", "serves"] },
      to: { type: "string", description: "The unit it serves, u-…" },
      note: { type: "string", maxLength: 300 },
      unlink: { type: "boolean" },
    }, ["from", "rel", "to"]),
    annotations: { ...WRITE, idempotentHint: false },
    run: async (args, port) => {
      const from = String(args.from ?? ""), to = String(args.to ?? "");
      if (!UNIT_ID.test(from) || !UNIT_ID.test(to)) throw new ToolRefused("Units are named by their ids, u-….");
      const t = await organisationOf(args, port);
      if (args.unlink === true) return writeOp(port, "unlinkUnit", { tenantId: t, from, rel: args.rel, to });
      return writeOp(port, "linkUnit", { tenantId: t, from, rel: args.rel, to, ...(args.note ? { note: text(args.note, 300) } : {}) });
    },
  },
  {
    name: "orders",
    title: "Expected orders",
    description:
      "Order lines the organisation expects (open), or all of them: shop, order number, title, quantity, how many " +
      "arrived, and the article each is. A line stays expected until a person checks the part in.",
    inputSchema: obj({ ...organisationArg, status: { type: "string", enum: ["open", "arrived", "dropped", "all"] } }),
    annotations: READ,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const status = args.status === "all" ? "" : String(args.status ?? "open");
      const rows = (await readOp<Record<string, unknown>[]>(port, "orders", { tenantId: t, status })) ?? [];
      return rows.slice(0, 300).map(({ id, supplier, orderRef, orderedAt, title, sku, qty, arrived, status: s, articleId, articleName }) =>
        ({ id, supplier, orderRef, orderedAt, title, sku, qty, arrived, status: s, articleId, articleName }));
    },
  },
  {
    name: "check_order",
    title: "Check an order against the stock",
    description:
      "Writes nothing. Before adding a supplier's order, check it: for each line, whether the stock has it for " +
      "sure (by the shop's number, the maker's part number, or its whole name), which articles look alike (with a " +
      "score), whether the line was read before, and whether this order was. Show the person the result as a " +
      "table with what you propose for each line, and wait for their yes.",
    inputSchema: orderSchema(lineSchema),
    annotations: READ,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const o = orderArgs(args);
      return readOp(port, "checkOrder", { tenantId: t, ...o });
    },
  },
  {
    name: "add_order",
    title: "Add an order as expected",
    description:
      "Only after the person said yes to check_order's table. Adds the lines they kept as EXPECTED: nothing is in " +
      "stock until a person checks each part in on the site's Intake tab. A line names its articleId when the " +
      "stock has it; a new part carries its article draft instead, made at check-in. A line read before is not " +
      "added twice. Does not receive stock, accept articles or check anything in.",
    inputSchema: orderSchema(lineSchema),
    annotations: WRITE,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const o = orderArgs(args);
      const lines = o.lines.map((l) => {
        const a = (l.article ?? {}) as Record<string, unknown>;
        return {
          title: text(l.title, 200), sku: text(l.sku, 40), qty: l.qty, unitPrice: l.unitPrice, currency: l.currency,
          what: l.what ?? "bulk",
          ...(l.articleId ? { articleId: l.articleId } : { article: { ...a, name: text(a.name, 120) ?? text(l.title, 120) } }),
        };
      });
      const got = (await writeOp<{ added?: Record<string, unknown>[]; skipped?: number }>(port, "ordersAdd", { tenantId: t, ...o, lines })) ?? {};
      return {
        added: (got.added ?? []).map(({ id, title, qty, articleId }) => ({ id, title, qty, articleId })),
        skipped: got.skipped ?? 0,
        next: "Check the parts in on the Intake tab when they arrive: Check in on the line, or scan them at the shelf.", link: intakeLink(port, t) };
    },
  },
  {
    name: "link_shop_number",
    title: "Put a shop's number on an article",
    description:
      "Only after the person said yes. Puts a shop's article number (shop:NUMBER, as elv.de:118383 or " +
      "amazon.de:B0EXAMPLE1) on an article the stock has, so the next order of it is recognised. Changes nothing else.",
    inputSchema: obj({
      ...organisationArg,
      articleId: { type: "string", description: "The article, a-…" },
      ref: { type: "string", description: "shop:NUMBER, the shop by its domain." },
    }, ["articleId", "ref"]),
    annotations: { ...WRITE, idempotentHint: true },
    run: async (args, port) => {
      const articleId = String(args.articleId ?? "");
      if (!ARTICLE.test(articleId)) throw new ToolRefused("An article is named by its id, a-….");
      const ref = String(args.ref ?? "").trim();
      const [shop, number] = ref.split(":");
      if (!shop || !number || !SUPPLIER.test(shop.toLowerCase())) throw new ToolRefused("A shop's number is shop:NUMBER, as elv.de:118383.");
      if (ORDER_NUMBER.test(number)) throw new ToolRefused(`${number} is an order number, not the shop's article number.`);
      const t = await organisationOf(args, port);
      const got = await writeOp(port, "articleRef", { tenantId: t, articleId, ref: `${shop.toLowerCase()}:${number.toUpperCase()}` });
      return { ...(got as object), link: articleLink(port, t, articleId) };
    },
  },
  {
    name: "whats_this",
    title: "What is this? (the intake)",
    description:
      "What waits in the intake to be identified: things a person photographed with \"What is this?\" on the phone or " +
      "the PC (ask: true), and labels scanned at the shelf. Each with its note, where it lies, how many photos, and a " +
      "suggestion if someone said what it is already. Look at one with look_at_item.",
    inputSchema: obj({ ...organisationArg }),
    annotations: READ,
    run: async (args, port) => {
      const t = await organisationOf(args, port);
      const rows = (await readOp<Record<string, unknown>[]>(port, "intake", { tenantId: t })) ?? [];
      return rows
        .sort((a, b) => Number(Boolean(b.ask)) - Number(Boolean(a.ask)))
        .slice(0, 100)
        .map((x) => ({
          id: x.id, ask: Boolean(x.ask), status: x.status, note: x.note, qty: x.qty, place: x.placeName,
          photos: Array.isArray(x.photos) ? x.photos.length : 0, at: x.at,
          ...(x.known ? { known: x.known } : {}), ...(x.suggestion ? { suggestion: x.suggestion } : {}),
        }));
    },
  },
  {
    name: "look_at_item",
    title: "Look at an intake item",
    description:
      "One intake item with its photos, to identify it: what it is, its maker and part number, read off the rating " +
      "plate or the markings. Also the article it may be already. Then compare with the stock (stock, article) and " +
      "say what you see before identify_item.",
    inputSchema: obj({
      ...organisationArg,
      id: { type: "string", description: "The item, i-…" },
      photo: { type: "integer", minimum: 1, maximum: 6, description: "Only this photo (1 = the first), when not all came at once." },
    }, ["id"]),
    annotations: READ,
    run: async (args, port) => {
      const id = String(args.id ?? "");
      if (!INTAKE_ID.test(id)) throw new ToolRefused("An intake item is named by its id, i-….");
      const t = await organisationOf(args, port);
      const got = await readOp<{ item: Record<string, unknown>; photos: { id: string; url: string }[]; article: unknown }>(port, "intakeGet", { tenantId: t, id });
      const all = (got.photos ?? []).slice(0, 6);
      const want = args.photo ? [Number(args.photo) - 1] : all.map((_, i) => i);
      // an answer stays under the Function URL's 6 MB: photos until the budget is spent, the rest asked for one by one
      const images: { data: string; mimeType: string }[] = [];
      const shown: number[] = [];
      let budget = IMAGE_BUDGET;
      for (const i of want) {
        const p = all[i];
        const img = p && port.image ? await port.image(p.url) : null;
        if (!img || img.data.length > budget) continue;
        budget -= img.data.length; images.push(img); shown.push(i + 1);
      }
      const { tenantId: _t, ...item } = got.item ?? {};
      const missing = want.map((i) => i + 1).filter((n) => n <= all.length && !shown.includes(n));
      return new WithImages({
        item, article: got.article, photos: all.length, shown,
        ...(missing.length ? { more: `Photos ${missing.join(", ")} did not fit; ask for each with photo: n.` } : {}),
        link: `${port.site}materials/?w=${t}&tab=intake`,
      }, images);
    },
  },
  {
    name: "identify_item",
    title: "Say what an intake item is",
    description:
      "Only after the person saw what you found and said yes. Says what an intake item is, as a suggestion an admin " +
      "checks and checks in on the site: nothing goes into the stock before. what: device (one unit, tracked by serial), " +
      "box (a box or bag of parts) or bulk (loose parts). articleId when the stock has the article already (look it up " +
      "first); else article {name, category, manufacturer, mpn, unit, note}. serial, qty, boxName as seen. sure: how sure " +
      "you are, per field (high, medium, low). Never guess a maker or a part number you can't read.",
    inputSchema: obj({
      ...organisationArg,
      id: { type: "string", description: "The item, i-…" },
      what: { type: "string", enum: ["device", "box", "bulk"] },
      articleId: { type: "string", description: "An article the stock has, a-…" },
      article: obj({
        name: { type: "string", maxLength: 200 }, category: { type: "string", maxLength: 60 },
        manufacturer: { type: "string", maxLength: 120 }, mpn: { type: "string", maxLength: 80 },
        unit: { type: "string", maxLength: 10 }, note: { type: "string", maxLength: 500 },
      }),
      serial: { type: "string", maxLength: 80 },
      qty: { type: "integer", minimum: 1, maximum: 100000 },
      boxName: { type: "string", maxLength: 120 },
      sure: { type: "object", additionalProperties: { type: "string", enum: ["high", "medium", "low"] } },
      note: { type: "string", maxLength: 500 },
    }, ["id", "what"]),
    annotations: { ...WRITE, idempotentHint: true },
    run: async (args, port) => {
      const id = String(args.id ?? "");
      if (!INTAKE_ID.test(id)) throw new ToolRefused("An intake item is named by its id, i-….");
      const articleId = args.articleId ? String(args.articleId) : undefined;
      if (articleId && !ARTICLE.test(articleId)) throw new ToolRefused("An article is named by its id, a-….");
      const raw = (args.article ?? {}) as Record<string, unknown>;
      const mpn = text(raw.mpn, 80);
      if (mpn && ORDER_NUMBER.test(mpn)) throw new ToolRefused(`${mpn} is an order number, not a part number.`);
      const t = await organisationOf(args, port);
      const suggestion = {
        what: args.what, ...(articleId ? { articleId } : { article: raw }), serial: text(args.serial, 80),
        qty: args.qty, boxName: text(args.boxName, 120), sure: args.sure, note: text(args.note, 500),
      };
      const got = await writeOp(port, "intakeDescribe", { tenantId: t, id, suggestion: JSON.parse(JSON.stringify(suggestion)) });
      return { ...(got as object), next: "An admin checks it in on Materials → Intake, and says where it goes.", link: `${port.site}materials/?w=${t}&tab=intake` };
    },
  },
  {
    name: "connectors",
    title: "Connectors",
    description:
      "The connectors the stock knows (ADR-0029), by group: usb, video, audio, ac (mains), dc, pc (inside a PC), net " +
      "(network and radio), board, card (memory cards, SIM, smart card), ikea (IKEA lighting: the 24 V LED plug, the driver power cord). Each with its code, its name, the words " +
      "people use and how to tell it from its look-alikes, and fits: the other sockets its plug also goes into (a " +
      "hybrid E/F mains plug into German and French sockets). Search by words in any language (\"hohlstecker 2.5\", " +
      "\"kaltgeräte\", \"t-flash\"). Use the codes with set_connectors, and stock's connector filter.",
    inputSchema: obj({ query: { type: "string", maxLength: 100 }, group: { type: "string", maxLength: 20 } }),
    annotations: READ,
    run: async (args) => {
      const words = (text(args.query, 100) ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const group = text(args.group, 20);
      return CONNECTOR_LIST
        .filter((c) => c.group && (!group || c.group === group))
        .filter((c) => {
          const hay = [c.code, ...Object.values(c.label), c.words ?? "", c.hint?.en ?? ""].join(" ").toLowerCase();
          return words.every((w) => hay.includes(w));
        })
        .map((c) => ({ code: c.code, group: c.group, name: c.label.en, de: c.label.de, tell: c.hint?.en, ...(c.fits ? { fits: c.fits } : {}) }));
    },
  },
  {
    name: "set_connectors",
    title: "Set an article's connectors",
    description:
      "Only after the person saw the list and said yes. Says what an article plugs in with: each connector by its code " +
      "(from connectors), plug or socket, and how many. A cable lists both ends (USB-A plug, USB-C plug); a power " +
      "supply its output plug and its mains inlet; a power strip its sockets. mode add (the default) keeps what the " +
      "article has; replace sets the whole list. Take them from the product page, the photos or the person, never guess " +
      "a barrel's size. Only an admin of the organisation, with two-step sign-in, may do it.",
    inputSchema: obj({
      ...organisationArg,
      articleId: { type: "string", description: "The article, a-…" },
      connectors: {
        type: "array", maxItems: MAX_CONNECTORS,
        items: obj({ code: { type: "string", maxLength: 40 }, side: { type: "string", enum: [...SIDES] }, count: { type: "integer", minimum: 1, maximum: 99 } }, ["code"]),
      },
      mode: { type: "string", enum: ["add", "replace"] },
    }, ["articleId", "connectors"]),
    annotations: { ...WRITE, idempotentHint: true },
    run: async (args, port) => {
      const articleId = String(args.articleId ?? "");
      if (!ARTICLE.test(articleId)) throw new ToolRefused("An article is named by its id, a-….");
      const given = Array.isArray(args.connectors) ? (args.connectors as Record<string, unknown>[]) : [];
      const known = new Set(CONNECTOR_LIST.filter((c) => c.group).map((c) => c.code));
      const unknown = given.map((x) => String(x.code ?? "")).filter((c) => !known.has(c));
      if (unknown.length) throw new ToolRefused(`No connector ${unknown.join(", ")}: look the codes up with connectors.`);
      const t = await organisationOf(args, port);
      const fresh = given.map((x) => ({ c: String(x.code), ...(x.side ? { side: String(x.side) } : {}), ...(Number(x.count) > 1 ? { n: Number(x.count) } : {}) }));
      let list = fresh;
      if (args.mode !== "replace") {
        const had = ((await readOp<{ article?: { connectors?: { c: string; side?: string; n?: number }[] } }>(port, "article", { tenantId: t, id: articleId }))?.article?.connectors) ?? [];
        list = [...had.filter((h) => !fresh.some((f) => f.c === h.c && (f.side ?? "") === (h.side ?? ""))), ...fresh];
      }
      const got = await writeOp(port, "articleConnectors", { tenantId: t, articleId, connectors: list });
      return { ...(got as object), link: `${port.site}materials/?w=${t}&a=${articleId}` };
    },
  },
  {
    name: "datasheet_template",
    title: "Datasheet template",
    description: "What an article's datasheet asks for (ADR-0031): the fields of its category's form, in order, each with " +
      "its characteristic's IRI (for schema:propertyID), its labels, kind (number, range, text, choice, yesno), UN/CEFACT " +
      "unitCode or unitText, choices, and the Brick property it matches. Give an article (its category is used) or a " +
      "category (top/sub, e.g. power/batteries). Read it before propose_datasheet and show the person the same fields.",
    inputSchema: obj({
      ...organisationArg,
      articleId: { type: "string", description: "The article, a-…" },
      category: { type: "string", maxLength: 60, description: "A category, top or top/sub, when there is no article." },
    }, []),
    annotations: READ,
    run: async (args, port) => {
      const articleId = args.articleId === undefined ? "" : String(args.articleId);
      if (articleId && !ARTICLE.test(articleId)) throw new ToolRefused("An article is named by its id, a-….");
      const t = await organisationOf(args, port);
      return await readOp(port, "sheetTemplate", articleId ? { tenantId: t, articleId } : { tenantId: t, category: text(args.category, 60) ?? "other" });
    },
  },
  {
    name: "propose_datasheet",
    title: "Propose an article's datasheet",
    description:
      "Only after the person saw the values and said yes. Proposes a datasheet for an article the stock has, as Turtle: it " +
      "waits until an admin accepts it on Materials, and replaces nothing before. Take every value from the maker's " +
      "datasheet or the shop's page, never invent one. One subject of type m5:Datasheet (a blank node is fine: it becomes " +
      "the article's). Values: schema:additionalProperty [ a schema:PropertyValue ; schema:name \"Output voltage\" ; " +
      "schema:value 20 ; schema:unitCode \"VLT\" ; schema:propertyID <https://maker-5.cloud/ontology#Char-output-voltage> ] " +
      "(or schema:minValue/maxValue). Fill the fields of datasheet_template first: each such value carries its field's IRI " +
      "as schema:propertyID and its unitCode; other values may follow without one. Units, UN/CEFACT: VLT V, 2Z mV, AMP A, " +
      "4K mA, WTT W, KWT kW, MMT mm, CMT cm, MTR m, GRM g, KGM kg, HTZ Hz, KHZ kHz, MHZ MHz, A86 GHz, OHM Ω, CEL °C, " +
      "E09 mAh, AMH Ah, 4L MB, E34 GB, C62 (a count), LUM lm, KEL K, M46 rpm, NU N·m, P1 %, MMK mm², INH in, DD °, SEC s. Also m5:interface \"USB-C\", m5:hasPin [ a m5:PinSpec ; " +
      "schema:name \"VCC\" ; m5:pinNumber 1 ; m5:pinRole m5:PinPower ] (PinPower, PinGround, PinSignal, PinAudio, " +
      "PinVideo, PinData), schema:url <the maker's PDF>, schema:description. Prefixes: m5: <https://maker-5.cloud/ontology#>, " +
      "schema: <https://schema.org/>.",
    inputSchema: obj({
      ...organisationArg,
      articleId: { type: "string", description: "The article, a-…" },
      turtle: { type: "string", maxLength: 32000, description: "The datasheet, as Turtle." },
    }, ["articleId", "turtle"]),
    annotations: { ...WRITE, idempotentHint: true },
    run: async (args, port) => {
      const articleId = String(args.articleId ?? "");
      if (!ARTICLE.test(articleId)) throw new ToolRefused("An article is named by its id, a-….");
      const ttl = String(args.turtle ?? "");
      if (!ttl.trim() || ttl.length > 32000) throw new ToolRefused("A datasheet is Turtle, at most 32 KB.");
      const t = await organisationOf(args, port);
      const got = await writeOp(port, "proposeDatasheet", { tenantId: t, articleId, ttl });
      return { ...(got as object), next: "An admin accepts it on Materials, in the article's details.", link: articleLink(port, t, articleId) };
    },
  },
  {
    name: "propose_articles",
    title: "Propose new articles",
    description:
      "Only after the person said yes. Proposes articles the stock lacks: they wait, with no stock, until an admin " +
      "accepts them on Materials. One whose name the stock has already is not made again. Usually add_order is " +
      "the better way, since its lines carry their article to be; use this for parts known but not ordered.",
    inputSchema: obj({
      ...organisationArg,
      articles: {
        type: "array", minItems: 1, maxItems: MAX_PROPOSE,
        items: {
          type: "object", additionalProperties: false, required: ["name"],
          properties: {
            name: { type: "string", maxLength: 120 },
            category: { type: "string" },
            tracking: { type: "string", enum: ["bulk", "serial"], description: "serial for devices counted one by one." },
            unit: { type: "string", enum: ["pcs", "m", "g", "ml", "set"] },
            manufacturer: { type: "string", maxLength: 80 },
            mpn: { type: "string", maxLength: 80 },
            family: { type: "string", enum: ["m5", "dhc"] },
            note: { type: "string", maxLength: 500 },
          },
        },
      },
    }, ["articles"]),
    annotations: WRITE,
    run: async (args, port) => {
      const list = Array.isArray(args.articles) ? (args.articles as Record<string, unknown>[]) : [];
      if (!list.length) throw new ToolRefused("Propose at least one article.");
      for (const a of list) {
        const mpn = text(a?.mpn, 80);
        if (mpn && ORDER_NUMBER.test(mpn)) throw new ToolRefused(`${mpn} is an order number, not a part number.`);
      }
      const t = await organisationOf(args, port);
      const got = await writeOp(port, "propose", { tenantId: t, articles: list.slice(0, MAX_PROPOSE) });
      return { proposed: got, next: "An admin accepts them on Materials.", link: `${port.site}materials/?w=${t}` };
    },
  },
  // the person's labels and their one print queue (ADR-0036)
  ...LABEL_TOOLS,
];

export const toolList = () =>
  TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations }));

/** One `tools/call`, as MCP content: the answer as JSON text, or the refusal as an error result. */
/** MCP content: the answer as text, and pictures (look_at_item). */
export type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export async function callTool(name: string, args: Record<string, unknown>, port: Port):
  Promise<{ content: [{ type: "text"; text: string }, ...Content[]]; structuredContent?: unknown; isError?: boolean }> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { content: [{ type: "text", text: `No tool called ${name}.` }], isError: true };
  try {
    const got = await tool.run(args ?? {}, port);
    const value = got instanceof WithImages ? got.value : got;
    const images = got instanceof WithImages ? got.images.map((i): Content => ({ type: "image", data: i.data, mimeType: i.mimeType })) : [];
    return { content: [{ type: "text", text: JSON.stringify(value, null, 1) }, ...images], structuredContent: { result: value } };
  } catch (err) {
    const message = err instanceof ToolRefused || err instanceof Error ? err.message : "That could not be done.";
    return { content: [{ type: "text", text: message }], isError: true };
  }
}
