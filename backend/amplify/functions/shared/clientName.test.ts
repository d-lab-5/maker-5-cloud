import { test } from "node:test";
import assert from "node:assert/strict";
import { clientKindOf, forgetClients, refuseChat } from "./clientName";

// The second line of defence (ADR-0025) fails closed: audit 2026-11-30, M-1.
const who = (clientId?: string) => ({ issuer: "https://cognito-idp.example.org/pool_EXAMPLE", claims: clientId ? { client_id: clientId } : {} });

test("the site's client is the site, claude.ai's is the chat", async () => {
  forgetClients();
  const names: Record<string, string> = { site1: "example-site-client", chat1: "maker5-claude" };
  const lookup = async (_p: string, c: string) => names[c] ?? null;
  assert.equal(await clientKindOf(who("site1"), lookup), "site");
  assert.equal(await clientKindOf(who("chat1"), lookup), "chat");
  await assert.doesNotReject(refuseChat(who("site1"), "X", lookup));
  await assert.rejects(refuseChat(who("chat1"), "X", lookup), /not done from a chat/);
});

test("a client that cannot be told is refused, and the failure is not remembered", async () => {
  forgetClients();
  let calls = 0;
  const failing = async () => { calls++; throw new Error("throttled"); };
  assert.equal(await clientKindOf(who("c2"), failing), "unknown");
  await assert.rejects(refuseChat(who("c2"), "X", failing), /Try again/);
  assert.equal(calls, 2, "a failure is looked up again next time");
  assert.equal(await clientKindOf(who("c2"), async () => "example-site-client"), "site");
  assert.equal(await clientKindOf(who(undefined)), "unknown", "a token naming no client");
  assert.equal(await clientKindOf(who("c3"), async () => null), "unknown", "a client the pool does not know");
});
