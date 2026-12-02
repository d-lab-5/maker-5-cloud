import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { CLAUDE_CALLBACKS, INSTRUCTIONS, REGISTRATION_MAX, authorizationServer, challenge, initialize, protectedResource, register, scopeOf } from "./protocol";
import { renderSkills } from "./skillFiles";
import { TokenRefused, verifyAccessToken } from "./token";
import { SKILLS, TOOLS, callTool, firstNameOf, toolList } from "./tools";
import type { Port } from "./tools";
import { CHAT_OPS } from "../materials/handler";

// The MCP server for claude.ai (ADR-0025 in maker-5-shared). Every name, number and address is invented.

const PLACES = { base: "https://abc.lambda-url.eu-central-1.on.aws", authDomain: "https://maker5-stage-1.auth.eu-central-1.amazoncognito.com" };

/* -- discovery -------------------------------------------------------------- */

test("the resource is the URL a person enters, and its own server is named", () => {
  const prm = protectedResource(PLACES);
  assert.equal(prm.resource, `${PLACES.base}/mcp`);
  assert.deepEqual(prm.authorization_servers, [PLACES.base]);
  assert.ok(prm.scopes_supported.includes(`${PLACES.base}/mcp/use`));
  const as = authorizationServer(PLACES);
  assert.equal(as.issuer, PLACES.base);
  assert.equal(as.authorization_endpoint, `${PLACES.authDomain}/oauth2/authorize`);
  assert.equal(as.token_endpoint, `${PLACES.authDomain}/oauth2/token`);
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.match(challenge(PLACES), /resource_metadata="https:\/\/abc\..*\/\.well-known\/oauth-protected-resource"/);
});

test("registration is offered with the public client, and answers only for claude's callbacks", () => {
  const withClient = { ...PLACES, clientId: "claude-client-1" };
  assert.equal((authorizationServer(PLACES) as Record<string, unknown>).registration_endpoint, undefined, "no client, no registration");
  const as = authorizationServer(withClient) as Record<string, unknown>;
  assert.equal(as.registration_endpoint, `${PLACES.base}/register`);
  assert.deepEqual(as.token_endpoint_auth_methods_supported, ["none"]);

  const ok = register(withClient, JSON.stringify({ client_name: "Claude", redirect_uris: [CLAUDE_CALLBACKS[0]], token_endpoint_auth_method: "none" }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.client_id, "claude-client-1");
  assert.ok(!("client_secret" in ok.body));

  const cases: [string, string][] = [
    [JSON.stringify({ redirect_uris: ["https://evil.example/cb"] }), "invalid_redirect_uri"],
    [JSON.stringify({ redirect_uris: [CLAUDE_CALLBACKS[1], "http://localhost:3118/callback"] }), "invalid_redirect_uri"],
    [JSON.stringify({}), "invalid_redirect_uri"],
    [JSON.stringify({ redirect_uris: [CLAUDE_CALLBACKS[0]], token_endpoint_auth_method: "client_secret_basic" }), "invalid_client_metadata"],
    ["{nope", "invalid_client_metadata"],
    ["[]", "invalid_client_metadata"],
    [" ".repeat(REGISTRATION_MAX + 1), "invalid_client_metadata"],
  ];
  for (const [raw, error] of cases) {
    const out = register(withClient, raw);
    assert.equal(out.status, 400, raw.slice(0, 40));
    assert.equal(out.body.error, error, raw.slice(0, 40));
  }
  assert.equal(register(PLACES, JSON.stringify({ redirect_uris: [CLAUDE_CALLBACKS[0]] })).status, 404);
});

test("initialize answers the revision asked for when it knows it, else its newest, as maker5", () => {
  const known = initialize(1, { protocolVersion: "2025-06-18" }, "1") as { result: { protocolVersion: string; serverInfo: { name: string } } };
  assert.equal(known.result.protocolVersion, "2025-06-18");
  assert.equal(known.result.serverInfo.name, "maker5");
  const other = initialize(1, { protocolVersion: "1999-01-01" }, "1") as { result: { protocolVersion: string } };
  assert.equal(other.result.protocolVersion, "2025-11-25");
  assert.match(INSTRUCTIONS, /never a part/);
});

/* -- the token -------------------------------------------------------------- */

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...(publicKey.export({ format: "jwk" }) as { n: string; e: string; kty: string }), kid: "k1" };
const ISSUER = "https://cognito-idp.eu-central-1.amazonaws.com/eu-central-1_EXAMPLE";
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function token(claims: Record<string, unknown>, header: Record<string, unknown> = { alg: "RS256", kid: "k1" }) {
  const head = `${b64(header)}.${b64(claims)}`;
  const sig = createSign("RSA-SHA256").update(head).sign(privateKey).toString("base64url");
  return `${head}.${sig}`;
}
const NOW = 1_800_000_000_000;
const good = { sub: "u1", client_id: "c1", token_use: "access", iss: ISSUER, exp: NOW / 1000 + 600, scope: `openid ${scopeOf(PLACES)}` };
const expect = { issuer: ISSUER, scope: scopeOf(PLACES), now: NOW };

test("a token signed by the pool, for this resource, passes", () => {
  assert.equal(verifyAccessToken(token(good), [jwk], expect).sub, "u1");
});

test("anything else is refused", () => {
  const cases: [string, string][] = [
    [token({ ...good, exp: NOW / 1000 - 1 }), "expired"],
    [token({ ...good, iss: "https://elsewhere" }), "another issuer"],
    [token({ ...good, token_use: "id" }), "not an access token"],
    [token({ ...good, scope: "openid" }), "missing scope"],
    [token(good, { alg: "none", kid: "k1" }), "unexpected algorithm"],
    [token(good, { alg: "RS256", kid: "k2" }), "unknown key"],
    [token(good).slice(0, -4) + "AAAA", "bad signature"],
    ["nonsense", "not a token"],
  ];
  for (const [t, why] of cases) {
    assert.throws(() => verifyAccessToken(t, [jwk], expect), (e: unknown) => e instanceof TokenRefused && e.message === why, why);
  }
});

/* -- the tools -------------------------------------------------------------- */

const T1 = "t-23456789ab";
const T2 = "t-456789abcd";

function fakePort(orgs = [{ id: T1, name: "Example workshop", admin: true }]) {
  const calls: { query: string; op: string; args: Record<string, unknown> }[] = [];
  const port: Port & { calls: typeof calls } = {
    calls,
    site: "https://stage.example.org/",
    async person() {
      return { email: "jane.roe@example.org", name: "Jane" };
    },
    async gql(query, variables) {
      const op = String(variables?.op);
      const args = JSON.parse(String(variables?.args ?? "{}"));
      calls.push({ query, op, args });
      const field = query.includes("changeMaterials") ? "changeMaterials" : "materials";
      const answer: Record<string, unknown> = {
        workspaces: orgs,
        articles: [{ id: "a-aaaaaaaaaa", name: "Example switch", onHand: 3, reserved: 0, free: 3, tenantId: T1, createdBy: "someone" }],
        checkOrder: { alreadyRead: false, lines: [] },
        ordersAdd: { added: [{ id: "o-1", title: "Example switch", qty: 1, tenantId: T1, by: "x" }], skipped: 0 },
        articleRef: { id: "a-aaaaaaaaaa", supplierRefs: ["elv.de:100001"] },
        propose: [{ id: "a-bbbbbbbbbb", name: "Example board", status: "proposed" }],
        intake: [{ id: "i-2222222222", status: "new", photos: [], at: "2026-11-30" }, { id: "i-3333333333", ask: true, status: "new", note: "Example black box", photos: [{ id: "p" }], at: "2026-11-30" }],
        intakeGet: { item: { id: "i-3333333333", ask: true, tenantId: T1 }, photos: [{ id: "aaaaaaaaaaaa", url: "https://bucket.s3.example.amazonaws.com/x" }], article: null },
        intakeDescribe: { id: "i-3333333333", suggestion: { what: "device" } },
        article: { article: { id: "a-aaaaaaaaaa", connectors: [{ c: "usb-a", side: "plug" }, { c: "usb-c", side: "plug" }] } },
        articleConnectors: { id: "a-aaaaaaaaaa", connectors: [] },
        linkUnit: { linked: { from: "u-aaaaaaaaaa", rel: "powers", to: "u-bbbbbbbbbb" }, connectors: { fits: [] } },
      };
      return { [field]: JSON.stringify(answer[op] ?? null) } as never;
    },
    async image() {
      return { data: "AAAA", mimeType: "image/jpeg" };
    },
  };
  return port;
}

const order = { supplier: "Shop.Example.org", orderRef: "000-0000000-0000003", orderedAt: "2026-11-20", lines: [{ title: "Example switch", sku: "B0EXAMPLE1", qty: 1 }] };
const call = async (name: string, args: Record<string, unknown>, port = fakePort()) => {
  const out = await callTool(name, args, port);
  return { out, port, value: out.isError ? undefined : JSON.parse(out.content[0].text) };
};

test("the tools write expected lines, proposals (articles, datasheets) and shop numbers only; none receives, accepts, checks in or deletes", () => {
  const writers = TOOLS.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name);
  assert.deepEqual(writers.sort(), ["add_order", "identify_item", "link_shop_number", "link_units", "make_label", "propose_articles", "propose_datasheet", "queue_labels", "set_connectors"]);
  for (const t of toolList()) {
    assert.doesNotMatch(t.name, /receive|accept|check_in|checkin|delete|adjust|mint|retire/);
    assert.equal((t.inputSchema as { additionalProperties: boolean }).additionalProperties, false, t.name);
  }
});

test("every operation a tool calls is one the materials function allows a chat, and the dangerous ones are not", async () => {
  const used = new Set<string>();
  for (const [name, args] of [
    ["organisations", {}], ["stock", { query: "switch" }], ["article", { id: "a-aaaaaaaaaa" }], ["boxes", {}], ["resolve_code", { code: "x" }],
    ["orders", {}], ["check_order", order], ["add_order", order], ["link_shop_number", { articleId: "a-aaaaaaaaaa", ref: "elv.de:100001" }],
    ["propose_articles", { articles: [{ name: "Example board" }] }],
    ["propose_datasheet", { articleId: "a-aaaaaaaaaa", turtle: "[] a <https://maker-5.cloud/ontology#Datasheet> ." }],
    ["whats_this", {}], ["look_at_item", { id: "i-3333333333" }], ["connectors", { query: "hohlstecker" }],
    ["set_connectors", { articleId: "a-aaaaaaaaaa", connectors: [{ code: "usb-c", side: "plug" }] }],
    ["link_units", { from: "u-aaaaaaaaaa", rel: "powers", to: "u-bbbbbbbbbb" }], ["identify_item", { id: "i-3333333333", what: "device", article: { name: "Example adapter" } }],
  ] as [string, Record<string, unknown>][]) {
    const { port, out } = await call(name, args);
    assert.ok(!out.isError, `${name}: ${out.content[0].text}`);
    for (const c of port.calls) used.add(c.op);
  }
  for (const op of used) assert.ok(CHAT_OPS.has(op), op);
  for (const op of ["receive", "adjust", "acceptArticle", "intakeCheckIn", "deleteArticle", "deleteUnit", "saveArticle", "mintCodes", "deleteBox", "saveDatasheet", "acceptDatasheet", "dropDatasheet", "orderCheckIn"]) {
    assert.ok(!CHAT_OPS.has(op), op);
  }
});

test("check_order reads, with the order as given and the shop lowercased", async () => {
  const { port } = await call("check_order", order);
  const c = port.calls.find((x) => x.op === "checkOrder")!;
  assert.match(c.query, /^query /);
  assert.equal(c.args.tenantId, T1);
  assert.equal(c.args.supplier, "shop.example.org");
});

test("an order number is never sent as a shop's or maker's number", async () => {
  const asSku = await call("add_order", { ...order, lines: [{ title: "Example switch", sku: "000-0000000-0000003" }] });
  assert.ok(asSku.out.isError);
  assert.match(asSku.out.content[0].text, /order's number/);
  const asMpn = await call("add_order", { ...order, lines: [{ title: "Example switch", article: { mpn: "111-2222222-3333333" } }] });
  assert.ok(asMpn.out.isError);
  const asRef = await call("link_shop_number", { articleId: "a-aaaaaaaaaa", ref: "amazon.de:111-2222222-3333333" });
  assert.ok(asRef.out.isError);
  assert.equal(asSku.port.calls.filter((c) => c.op === "ordersAdd").length, 0);
});

test("add_order writes expected lines, a new part carrying its article to be, and links to the intake", async () => {
  const { value, port } = await call("add_order", { ...order, lines: [{ title: "Example board", what: "device", article: { category: "controllers/mcu" } }] });
  const c = port.calls.find((x) => x.op === "ordersAdd")!;
  assert.match(c.query, /^mutation /);
  const line = (c.args.lines as Record<string, unknown>[])[0];
  assert.deepEqual(line.article, { category: "controllers/mcu", name: "Example board" });
  assert.equal(value.added[0].id, "o-1");
  assert.ok(!("by" in value.added[0]), "no more than the line");
  assert.match(value.link, /tab=intake/);
});

test("an organisation is the one named and readable, or the only one", async () => {
  assert.ok((await call("stock", { organisation: "t-nope" })).out.isError);
  assert.match((await call("stock", { organisation: T2 })).out.content[0].text, /No such organisation/);
  const two = fakePort([{ id: T1, name: "A", admin: true }, { id: T2, name: "B", admin: false }]);
  assert.match((await call("stock", {}, two)).out.content[0].text, /name one/);
  assert.ok(!(await call("stock", { organisation: T2 }, two)).out.isError);
});

test("an unknown tool is an error result, not a crash", async () => {
  const out = await callTool("receive_stock", {}, fakePort());
  assert.ok(out.isError);
});

/* -- skills ----------------------------------------------------------------- */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "skills");

test("the skills the server names exist, and a person is greeted by their first name", () => {
  for (const s of SKILLS) assert.ok(existsSync(join(ROOT, s.name, "SKILL.md")), s.name);
  assert.equal(firstNameOf({ given_name: "Jane", name: "Jane Roe" }), "Jane");
  assert.equal(firstNameOf({ email: "jane.roe@example.org" }), "Jane");
  assert.equal(firstNameOf({}), undefined);
});

test("skills.generated.ts is skills/*/SKILL.md, as written by npm run contract", () => {
  const files = readdirSync(ROOT)
    .filter((n) => existsSync(join(ROOT, n, "SKILL.md")))
    .map((name) => ({ name, path: `${name}/SKILL.md`, content: readFileSync(join(ROOT, name, "SKILL.md"), "utf8") }));
  const kept = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "skills.generated.ts"), "utf8").split(String.fromCharCode(13)).join("");
  assert.equal(kept, renderSkills(files), "run npm run contract in backend/");
});

test("maker5 setup hands over the skill's file and its download link", async () => {
  const { value } = await call("setup", {});
  const s = value.steps[0].skills[0];
  assert.equal(s.download, "https://stage.example.org/skills/maker5-supplier-mail.zip");
  assert.match(s.file.content, /^---\nname: maker5-supplier-mail/);
});

test("What is this? (ADR-0028): the asks come first, the photos come as pictures, identifying is a suggestion", async () => {
  const list = await call("whats_this", {});
  assert.deepEqual(list.value.map((x: { id: string }) => x.id), ["i-3333333333", "i-2222222222"]);
  const look = await call("look_at_item", { id: "i-3333333333" });
  assert.equal(look.out.content.length, 2);
  assert.deepEqual(look.out.content[1], { type: "image", data: "AAAA", mimeType: "image/jpeg" });
  assert.equal(look.value.item.tenantId, undefined, "no tenant id handed back");
  const id = await call("identify_item", { id: "i-3333333333", what: "device", article: { name: "Example adapter", mpn: "000-0000000-0000003" } });
  assert.ok(id.out.isError, "an order number is no part number");
  const ok = await call("identify_item", { id: "i-3333333333", what: "device", articleId: "a-aaaaaaaaaa", sure: { articleId: "medium" } });
  const c = ok.port.calls.find((x) => x.op === "intakeDescribe")!;
  assert.deepEqual(c.args.suggestion, { what: "device", articleId: "a-aaaaaaaaaa", sure: { articleId: "medium" } });
  assert.match(c.query, /^mutation /);
  assert.ok((await call("look_at_item", { id: "nope" })).out.isError);
});

test("connectors (ADR-0029): looked up in any language, set by code, added to what the article has", async () => {
  const found = await call("connectors", { query: "kaltgeräte" });
  assert.ok(found.value.some((c: { code: string }) => c.code === "iec-c13"));
  assert.ok((await call("connectors", { group: "usb" })).value.every((c: { group: string }) => c.group === "usb"));
  const bad = await call("set_connectors", { articleId: "a-aaaaaaaaaa", connectors: [{ code: "warp-drive" }] });
  assert.ok(bad.out.isError);
  assert.equal(bad.port.calls.length, 0, "nothing sent for an unknown code");
  const add = await call("set_connectors", { articleId: "a-aaaaaaaaaa", connectors: [{ code: "usb-c", side: "plug", count: 2 }, { code: "schuko", side: "socket", count: 3 }] });
  const sent = add.port.calls.find((x) => x.op === "articleConnectors")!;
  assert.deepEqual(sent.args.connectors, [{ c: "usb-a", side: "plug" }, { c: "usb-c", side: "plug", n: 2 }, { c: "schuko", side: "socket", n: 3 }]);
  assert.match(sent.query, /^mutation /);
  const rep = await call("set_connectors", { articleId: "a-aaaaaaaaaa", connectors: [{ code: "usb-c" }], mode: "replace" });
  assert.deepEqual(rep.port.calls.find((x) => x.op === "articleConnectors")!.args.connectors, [{ c: "usb-c" }]);
});

test("look_at_item keeps an answer under the Function URL's limit and says which photos to ask for", async () => {
  const port = fakePort();
  const big = "A".repeat(3_000_000);
  port.image = async () => ({ data: big, mimeType: "image/jpeg" });
  const orig = port.gql.bind(port);
  port.gql = (async (q: string, v?: Record<string, unknown>) => (String(v?.op) === "intakeGet"
    ? { materials: JSON.stringify({ item: { id: "i-3333333333" }, photos: [1, 2, 3].map((n) => ({ id: `p${n}`, url: "https://x.s3.example.amazonaws.com/" + n })), article: null }) }
    : orig(q, v))) as never;
  const out = await callTool("look_at_item", { id: "i-3333333333" }, port);
  assert.equal(out.content.length, 2, "one photo fits");
  const v = JSON.parse(out.content[0].text);
  assert.deepEqual(v.shown, [1]);
  assert.match(v.more, /2, 3/);
  const one = await callTool("look_at_item", { id: "i-3333333333", photo: 3 }, port);
  assert.deepEqual(JSON.parse(one.content[0].text).shown, [3]);
});
