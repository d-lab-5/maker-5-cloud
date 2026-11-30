import type { LambdaFunctionURLEvent, LambdaFunctionURLResult } from "aws-lambda";
import {
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
  ListUserPoolClientsCommand,
} from "@aws-sdk/client-cognito-identity-provider";

import { authorizationServer, challenge, failure, initialize, protectedResource, register, result, scopeOf } from "./protocol";
import type { Places, Rpc } from "./protocol";
import { TokenRefused, verifyAccessToken } from "./token";
import type { AccessClaims, Jwk } from "./token";
import { callTool, firstNameOf, toolList } from "./tools";
import type { Port } from "./tools";

/**
 * The MCP server for claude.ai (ADR-0025 in maker-5-shared), built as
 * OntoVibeShift's is: stateless streamable HTTP, one JSON answer per POST,
 * behind a Function URL with no AWS auth of its own.
 *
 * The boundary is the token. A request without a valid Cognito access token,
 * issued to claude.ai's client (`maker5-claude`) with this resource's scope,
 * gets a 401 that tells claude.ai where to sign in, and nothing else. With
 * one, the tools call AppSync AS THE PERSON, with that same token: the server
 * holds no rights of its own, so what a person cannot do on the site cannot
 * be done here either.
 */

const REGION = process.env.AWS_REGION!;
const USER_POOL_ID = process.env.USER_POOL_ID!;
const AUTH_DOMAIN = process.env.AUTH_DOMAIN!;
const APPSYNC_URL = process.env.APPSYNC_URL!;
const SITE_URL = process.env.SITE_URL || "https://maker5.cloud/";
const VERSION = process.env.MAKER5_VERSION || "1";
const CHAT_CLIENT_NAME = "maker5-claude";
const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`;

const idp = new CognitoIdentityProviderClient({});
let keys: Jwk[] | null = null;
const clientNames = new Map<string, string | null>();
let claudeClient: Promise<string | undefined> | null = null;

/**
 * claude.ai's public client's id, found by its name in the pool and kept for
 * the life of this instance. Looked up, not passed in: the client's resource
 * server is named after this function's URL, so an environment variable
 * naming the client would make the function depend on the client and close
 * a loop CloudFormation refuses. Without it, registration is not offered.
 */
function claudeClientId(): Promise<string | undefined> {
  claudeClient ??= (async () => {
    let next: string | undefined;
    do {
      const r = await idp.send(new ListUserPoolClientsCommand({ UserPoolId: USER_POOL_ID, MaxResults: 60, NextToken: next }));
      const hit = r.UserPoolClients?.find((c) => c.ClientName === CHAT_CLIENT_NAME);
      if (hit?.ClientId) return hit.ClientId;
      next = r.NextToken;
    } while (next);
    return undefined;
  })().catch((err: unknown) => {
    console.error("[mcp] the claude.ai client could not be found", (err as Error).name);
    claudeClient = null;
    return undefined;
  });
  return claudeClient;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}): LambdaFunctionURLResult => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  body: JSON.stringify(body),
});

async function jwks(): Promise<Jwk[]> {
  if (keys) return keys;
  const r = await fetch(`${ISSUER}/.well-known/jwks.json`);
  if (!r.ok) throw new Error("The user pool's keys could not be read.");
  keys = ((await r.json()) as { keys: Jwk[] }).keys;
  return keys;
}

async function clientName(clientId: string): Promise<string | null> {
  if (clientNames.has(clientId)) return clientNames.get(clientId) ?? null;
  const r = await idp.send(new DescribeUserPoolClientCommand({ UserPoolId: USER_POOL_ID, ClientId: clientId }));
  const name = r.UserPoolClient?.ClientName ?? null;
  clientNames.set(clientId, name);
  return name;
}

async function authenticate(event: LambdaFunctionURLEvent, places: Places): Promise<{ token: string; claims: AccessClaims }> {
  const header = event.headers?.authorization ?? event.headers?.Authorization ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim();
  if (!token) throw new TokenRefused("no token");
  let claims: AccessClaims;
  try {
    claims = verifyAccessToken(token, await jwks(), { issuer: ISSUER, scope: scopeOf(places) });
  } catch (err) {
    if (err instanceof TokenRefused && err.message === "unknown key") keys = null; // the pool rotated: read again next time
    throw err;
  }
  if ((await clientName(claims.client_id)) !== CHAT_CLIENT_NAME) throw new TokenRefused("another client");
  return { token, claims };
}

function portFor(token: string, claims: AccessClaims): Port {
  let user: Promise<Record<string, string>> | null = null;
  /** The person's Cognito attributes, read once per request. */
  const attributes = () =>
    (user ??= idp
      .send(new AdminGetUserCommand({ UserPoolId: USER_POOL_ID, Username: claims.username ?? claims.sub }))
      .then((u) => Object.fromEntries((u.UserAttributes ?? []).map((a) => [a.Name ?? "", a.Value ?? ""])))
      .catch((): Record<string, string> => ({})));
  return {
    site: SITE_URL,
    async gql(query, variables) {
      const r = await fetch(APPSYNC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token },
        body: JSON.stringify({ query, variables: variables ?? {} }),
      });
      const body = (await r.json().catch(() => ({}))) as { data?: unknown; errors?: { message?: string }[] };
      if (Array.isArray(body.errors) && body.errors.length) {
        throw new Error(body.errors.map((e) => e.message ?? "refused").join("; "));
      }
      if (!r.ok || !body.data) throw new Error("The stock could not be read.");
      return body.data as never;
    },
    async person() {
      const a = await attributes();
      return { email: a.email || undefined, name: firstNameOf(a) };
    },
    async image(url) {
      return fetchPhoto(url);
    },
  };
}

/**
 * An intake photo by the signed link the materials function handed out
 * (ADR-0028): https, the organisation's storage only, at most 2 MB. The link
 * was signed for the person by the function; this server holds no rights.
 */
async function fetchPhoto(url: string): Promise<{ data: string; mimeType: string } | null> {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || !u.hostname.endsWith(".amazonaws.com")) return null;
  const r = await fetch(u, { redirect: "error" }).catch(() => null);
  if (!r?.ok) return null;
  const mimeType = (r.headers.get("content-type") ?? "").split(";")[0];
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return null;
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.length > 2 * 1024 * 1024) return null;
  return { data: bytes.toString("base64"), mimeType };
}

async function rpc(message: Rpc, port: Port) {
  const { id, method, params } = message;
  switch (method) {
    case "initialize":
      return initialize(id, params, VERSION);
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, { tools: toolList() });
    case "tools/call":
      return result(id, await callTool(String(params?.name ?? ""), (params?.arguments as Record<string, unknown>) ?? {}, port));
    default:
      return failure(id, -32601, `No method ${method}.`);
  }
}

export const handler = async (event: LambdaFunctionURLEvent): Promise<LambdaFunctionURLResult> => {
  const host = event.requestContext.domainName;
  const places: Places = { base: `https://${host}`, authDomain: AUTH_DOMAIN };
  const method = event.requestContext.http.method;
  const path = event.rawPath.replace(/\/+$/, "") || "/";

  if (method === "GET" && (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp")) {
    return json(200, protectedResource(places));
  }
  if (method === "GET" && (path === "/.well-known/oauth-authorization-server" || path === "/.well-known/openid-configuration")) {
    return json(200, authorizationServer({ ...places, clientId: await claudeClientId() }));
  }
  if (path === "/register") {
    if (method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "";
    const out = register({ ...places, clientId: await claudeClientId() }, raw);
    return json(out.status, out.body);
  }
  if (path !== "/mcp") return json(404, { error: "not_found" });
  if (method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "POST" });

  let who: { token: string; claims: AccessClaims };
  try {
    who = await authenticate(event, places);
  } catch (err) {
    const known = err instanceof TokenRefused;
    if (!known) console.error("[mcp] authentication failed", (err as Error).name);
    return json(401, { error: "invalid_token" }, { "WWW-Authenticate": challenge(places, known ? "invalid_token" : undefined) });
  }

  let message: Rpc;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "";
    message = JSON.parse(raw);
  } catch {
    return json(400, failure(null, -32700, "Not JSON."));
  }
  if (Array.isArray(message) || message?.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return json(400, failure(null, -32600, "One JSON-RPC 2.0 message per request."));
  }
  // A notification (no id) is acknowledged and needs no answer.
  if (message.id === undefined) return { statusCode: 202, body: "" };

  const out = await rpc(message, portFor(who.token, who.claims));
  console.log(JSON.stringify({ mcp: message.method, tool: message.params?.name, sub: who.claims.sub }));
  return json(200, out);
};
