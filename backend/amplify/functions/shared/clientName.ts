import {
  CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
} from "@aws-sdk/client-cognito-identity-provider";

/**
 * The name of the app client that issued a caller's token, looked up in the
 * user pool by the token's client id, cached per container. An ID token names
 * its client in `aud`, an access token in `client_id`.
 *
 * claude.ai's client (`maker5-claude`, ADR-0025 in maker-5-shared) reaches the organization as the
 * person, through the MCP server's tools. A function that does something no
 * tool offers refuses it outright, so the token cannot be used to do more
 * than the tools do. Null when it cannot be told, which callers treat as "not
 * the chat": the tools are the first line, this is the second.
 */

export const CHAT_CLIENT_NAME = "maker5-claude";

const idp = new CognitoIdentityProviderClient({});
const names = new Map<string, string | null>();

export async function clientNameOf(identity: unknown): Promise<string | null> {
  const cognito = identity as { claims?: Record<string, unknown>; issuer?: string } | undefined;
  const claims = cognito?.claims ?? {};
  const clientId = (claims.client_id ?? claims.aud) as string | undefined;
  const userPoolId = String(cognito?.issuer ?? claims.iss ?? "").split("/").pop();
  if (!clientId || !userPoolId) return null;
  if (names.has(clientId)) return names.get(clientId) ?? null;
  try {
    const r = await idp.send(new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }));
    const name = r.UserPoolClient?.ClientName ?? null;
    names.set(clientId, name);
    return name;
  } catch {
    return null;
  }
}

/** Throws, with a message a caller may see, when the call comes from the chat. */
export async function refuseChat(identity: unknown, what: string): Promise<void> {
  if ((await clientNameOf(identity)) === CHAT_CLIENT_NAME) {
    throw new Error(`${what} is not done from a chat. Do it on the site.`);
  }
}
