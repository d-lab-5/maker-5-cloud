/**
 * The MCP server's wire (ADR-0025 in maker-5-shared): OAuth discovery documents and JSON-RPC,
 * stateless, one answer per request. Pure, so it is tested by `node --test`.
 *
 * claude.ai finds the sign-in through the protected-resource metadata
 * (RFC 9728) that a 401 points to, then the authorization server's metadata
 * (RFC 8414). Cognito publishes OpenID discovery but not every field claude.ai
 * reads, above all `code_challenge_methods_supported`, so this server serves
 * the authorization-server metadata itself: Cognito's own endpoints, named.
 * The person signs in at Cognito; nothing here sees a password.
 */

/** The MCP revisions this server answers; the newest is offered by default. */
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;

export const SCOPE_NAME = "use";

export interface Places {
  /** `https://<this function's host>`, from the request. */
  base: string;
  /** The Cognito domain, `https://<prefix>.auth.<region>.amazoncognito.com`. */
  authDomain: string;
  /**
   * claude.ai's one app client in the user pool, `maker5-claude`, public (no
   * secret). With it, registration is offered (ADR-0025).
   */
  clientId?: string;
}

/** Where claude.ai and claude.com send the sign-in back: the client's only callbacks. */
export const CLAUDE_CALLBACKS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"] as const;

/** The URL a person enters in claude.ai, and the OAuth resource it names. */
export const resourceOf = (p: Places) => `${p.base}/mcp`;
/** The scope a token must carry: the resource server's, named like it. */
export const scopeOf = (p: Places) => `${resourceOf(p)}/${SCOPE_NAME}`;

export function protectedResource(p: Places) {
  return {
    resource: resourceOf(p),
    authorization_servers: [p.base],
    scopes_supported: [scopeOf(p), "openid", "email"],
    bearer_methods_supported: ["header"],
    resource_name: "maker5",
  };
}

export function authorizationServer(p: Places) {
  return {
    issuer: p.base,
    authorization_endpoint: `${p.authDomain}/oauth2/authorize`,
    token_endpoint: `${p.authDomain}/oauth2/token`,
    revocation_endpoint: `${p.authDomain}/oauth2/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    // A public client (ADR-0025): PKCE instead of a secret.
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [scopeOf(p), "openid", "email"],
    ...(p.clientId ? { registration_endpoint: `${p.base}/register` } : {}),
  };
}

/** A registration request larger than this is not one. */
export const REGISTRATION_MAX = 8192;

/**
 * Dynamic client registration (RFC 7591), answered with the one client there
 * is (ADR-0025).
 *
 * Cognito registers no clients on request, so nothing is minted: every
 * claude.ai that asks is told the same public client id. That is safe
 * because of what the client is: its only callbacks are claude.ai's and
 * claude.com's, so a sign-in through it can only ever be handed to Claude,
 * and Claude then holds a token of the person who signed in, acting as them.
 * A request that names any other callback is refused, so no one is told the
 * id for a flow that could not work anyway.
 */
export function register(p: Places, raw: string): { status: number; body: Record<string, unknown> } {
  const bad = (error: string, description: string) => ({ status: 400, body: { error, error_description: description } });
  if (!p.clientId) return { status: 404, body: { error: "not_found" } };
  if (raw.length > REGISTRATION_MAX) return bad("invalid_client_metadata", "The request is too large.");
  let req: unknown;
  try {
    req = JSON.parse(raw);
  } catch {
    return bad("invalid_client_metadata", "The request is not JSON.");
  }
  if (!req || typeof req !== "object" || Array.isArray(req)) return bad("invalid_client_metadata", "The request is not an object.");
  const r = req as Record<string, unknown>;
  const uris = r.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.some((u) => typeof u !== "string")) {
    return bad("invalid_redirect_uri", "redirect_uris is required.");
  }
  if (uris.some((u) => !(CLAUDE_CALLBACKS as readonly string[]).includes(u as string))) {
    return bad("invalid_redirect_uri", "This server signs in for claude.ai and claude.com only.");
  }
  if (r.token_endpoint_auth_method !== undefined && r.token_endpoint_auth_method !== "none") {
    return bad("invalid_client_metadata", 'The client is public: token_endpoint_auth_method is "none".');
  }
  return {
    status: 201,
    body: {
      client_id: p.clientId,
      client_id_issued_at: 0,
      client_name: typeof r.client_name === "string" ? r.client_name.slice(0, 100) : "claude.ai",
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: [scopeOf(p), "openid", "email"].join(" "),
    },
  };
}

/** The WWW-Authenticate a 401 carries, so claude.ai can find the sign-in. */
export const challenge = (p: Places, error?: string) =>
  `Bearer resource_metadata="${p.base}/.well-known/oauth-protected-resource", scope="${scopeOf(p)}"` +
  (error ? `, error="${error}"` : "");

/* -- JSON-RPC --------------------------------------------------------------- */

export interface Rpc {
  jsonrpc: "2.0";
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export const result = (id: Rpc["id"], value: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result: value });
export const failure = (id: Rpc["id"], code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

export const INSTRUCTIONS =
  "maker5: an organisation's stock of parts (articles, units, boxes) and the orders it expects. " +
  "Read the stock with the read tools. To bring a supplier's order mail (ELV, Amazon, another shop) " +
  "into the stock: read the mail, call check_order with its shop, order number and lines, show the " +
  "person a table of each line with what check_order found (already ours, maybe the same as, new, " +
  "already read) and what you propose, and only after their yes call add_order, link_shop_number or " +
  "propose_articles. Lines arrive as expected and articles as proposed: a person accepts articles on " +
  "Materials and checks parts in on the Intake tab when they are on the shelf. Nothing here receives " +
  "stock, accepts, checks in or deletes.\n\n" +
  "An order number (Amazon's 000-0000000-0000000, ELV's) is the order's, in orderRef: never a part " +
  "number. A shop's article number (an ASIN, ELV's item number) is the line's sku. Never invent a " +
  "part number; leave it out.\n\n" +
  'When the person writes "maker5 hello": call hello and greet them by their first name, then say in ' +
  "one sentence what you can do with their order mails. When they write \"maker5 setup\": call setup " +
  "and walk through its steps one at a time. Give the skill download as a link the person clicks; do " +
  "not fetch it yourself.\n\n" +
  "Names, addresses, customer numbers and payment details in a mail are never written anywhere. " +
  "Speak plainly; keep ids and tool names out of your answers unless asked.";

export function initialize(id: Rpc["id"], params: Record<string, unknown> | undefined, version: string) {
  const asked = String(params?.protocolVersion ?? "");
  const protocolVersion = (PROTOCOL_VERSIONS as readonly string[]).includes(asked) ? asked : PROTOCOL_VERSIONS[0];
  return result(id, {
    protocolVersion,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: "maker5", title: "maker5", version },
    instructions: INSTRUCTIONS,
  });
}
