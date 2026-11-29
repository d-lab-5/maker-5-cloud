---
name: maker5-build-mcp
description: Build, extend, or troubleshoot the maker5 remote MCP server for claude.ai in the maker-5-cloud repository. Use when changing MCP protocol handling, OAuth/Cognito sign-in, tool definitions, the chat's allowed operations, the Lambda and its Function URL, the claude.ai skills, or MCP tests and docs. Built the way OntoVibeShift's ovs-build-mcp describes.
---

# Build the maker5 MCP server

Use this skill when implementing or changing the remote MCP server that claude.ai connects to. Ground changes in the current code and in ADR-0025 in maker-5-shared; this guide does not supersede them.

## Start with the design

Read the current implementation and its tests before editing:

- `backend/amplify/functions/mcp/handler.ts`: the Function URL entry point, discovery routes, `/register`, authentication and JSON-RPC dispatch.
- `backend/amplify/functions/mcp/protocol.ts`: OAuth metadata, registration, MCP initialization and the server's `INSTRUCTIONS`.
- `backend/amplify/functions/mcp/token.ts`: Cognito access-token verification, with no library.
- `backend/amplify/functions/mcp/tools.ts`: tool schemas, annotations, validation and implementations.
- `backend/amplify/functions/mcp/resource.ts` and the MCP section of `backend/amplify/backend.ts`: Lambda sizing, Function URL, Cognito domain, resource server, the `maker5-claude` client, environment and IAM.
- `backend/amplify/functions/materials/handler.ts`, `CHAT_OPS`: the operations a `maker5-claude` token may run. Everything else is refused.
- `backend/amplify/functions/shared/clientName.ts`: tells claude.ai's client from the site's. `tenants`, `edgeDeviceApproval`, `graphs` and `objectProxy` refuse it outright.
- `backend/amplify/functions/materials-shared/match.ts`: `check_order`'s "is it ours?".
- `backend/amplify/functions/mcp/mcp.test.ts` and `scope.test.ts`: protocol, token, tool and inventory coverage.
- ADR-0025 in maker-5-shared: claude.ai reaches the stock as the person.

**The architecture:**
- A stateless Lambda Function URL answers one JSON-RPC request per HTTP POST.
- The person signs in through Cognito's managed login, with two-step sign-in where they have it.
- The MCP server verifies the access token and forwards that same token to AppSync's `materials(op, args)` and `changeMaterials(op, args)`. It must not acquire rights of its own.
- The public OAuth discovery and registration routes are separate from the authenticated `/mcp`.

## Preserve the security boundary

Treat every new MCP tool as a new externally callable API.

1. **Authenticate `/mcp` before parsing or dispatching tools.**
   - Verify the JWT signature against the user pool's JWKS.
   - Check the issuer, `token_use: access`, the expiry, the resource scope `<url>/mcp/use`, and that the client's name is `maker5-claude`.
   - Keep key rotation: an unknown `kid` re-reads the JWKS.
2. **Call AppSync as the person, with their original access token.**
   - Never use the Lambda's role, a service account or an elevated token for stock data.
   - The function's role may only look up the client and the person (`ListUserPoolClients`, `DescribeUserPoolClient`, `AdminGetUser`).
3. **Keep human decisions human.** A chat may:
   - read;
   - check an order;
   - add lines as **expected** (`ordersAdd`);
   - **propose** articles (`propose`);
   - put a shop's number on an article (`articleRef`).

   Receiving, adjusting, accepting, checking in, deleting, minting codes and editing the catalogue are a person's, on the site. Don't add tools for them.
4. **Keep the second line in step with the first.** A tool's operation must be in `CHAT_OPS`, and nothing else may be. The materials function refuses a `maker5-claude` token for any other op, whatever the tools do.
5. **Validate inputs, but never treat validation or a model-supplied organisation id as authorization.** `store.ts` authorizes every call (`reads`, `administers`).
6. **Keep personal data out.** Order mails carry names, addresses, customer and payment details. No tool field takes them, and no log line holds a token, a request body or tool arguments.
7. **Order numbers are not part numbers.**
   - `ORDER_NUMBER` in `stock.ts` is refused as an mpn and as a sku.
   - The tools refuse an sku or mpn equal to the line's order number.
   - Keep both checks.
8. **Treat discovery and `/register` as public input.** Registration answers only for claude.ai's and claude.com's callbacks, with the one public `maker5-claude` client and PKCE. There is no client secret anywhere.

If a requested feature conflicts with ADR-0025 or these boundaries, stop and explain. Propose an ADR change first.

## Add or change a tool

1. **Define it in `TOOLS`** in `tools.ts`:
   - a clear name and title;
   - a description that says what the tool does **not** do;
   - a strict `inputSchema` (`additionalProperties: false`), bounded sizes and list counts;
   - honest `readOnlyHint`.
2. **Validate every argument at runtime.** Organisations are `t-…` and articles `a-…`. `organisationOf` takes the one named, or the only one the person has.
3. **Writes say they run only after the person's yes,** and return a small result with a site link.
4. **Errors are safe and actionable:** AppSync's message or a `ToolRefused`, never a stack trace.
5. **Add tests:**
   - the successful call, with the downstream op and variables;
   - invalid inputs;
   - an organisation the person isn't in;
   - the refusal of what the tool must not do.
6. **Update `packages/site/src/lib/mcpScope.ts`.** `scope.test.ts` requires the site's list to match `TOOLS`.
7. **Keep `INSTRUCTIONS`, the tool descriptions and `skills/maker5-supplier-mail/SKILL.md` consistent.**

## Change protocol or infrastructure

- **Test the OAuth behaviour claude.ai expects:**
  - discovery metadata, with `code_challenge_methods_supported: ["S256"]` and `token_endpoint_auth_methods_supported: ["none"]`;
  - the resource scope;
  - `initialize` and version negotiation;
  - the registration allowlist;
  - malformed JSON-RPC, notifications and unknown methods.
- **Keep `/mcp` and the scope `<url>/mcp/use` aligned** across the Function URL output, the resource server, the client, the metadata, the `401` challenge and the token check.
- **Mind the stack direction.** The MCP resources live in the `mcp` stack and point at the auth and data stacks, one way. The function finds its client **by name** at run time, because an environment variable naming it would close a CloudFormation cycle.
- **The Cognito domain prefix** is `maker5-<branch>-<stack uuid>`. It is unique, and carries no account id.
- **Review IAM as part of the feature:** the exact actions and resources, and why.

## Skills and generated files

- **The claude.ai skills** are `skills/<name>/SKILL.md` at the repository's root.
- **The site** zips each into `/skills/<name>.zip` at build (`packages/site/gatsby-node.ts`).
- **The MCP server** carries them in `skills.generated.ts`, so `setup` can hand the file over in the chat. Regenerate it after changing a skill:

```bash
npm --prefix backend run contract
```

**Validate from the repository root:**

```bash
npm --prefix backend test
npm --prefix backend run typecheck
npm --prefix packages/site run typecheck
```

Unit tests don't prove Cognito, IAM, the Function URL or CloudFormation. After a deploy, check them on stage:
- the two discovery documents;
- `/register` with a claude callback, and with another;
- a `401` with `resource_metadata` on `/mcp` without a token.

## Review checklist

- [ ] The access token is verified, and the person's own token is used for the stock.
- [ ] Every tool validates its inputs and bounds what it returns.
- [ ] No token, credential or personal data from a mail is in a result or a log.
- [ ] Every write is a proposal or an expected line, and listed in `CHAT_OPS`.
- [ ] The annotations say truthfully whether a tool writes.
- [ ] Protocol, token, tool, refusal and inventory tests cover the change.
- [ ] IAM, Cognito, environment, stack direction and outputs are reviewed if the infrastructure changed.
- [ ] `skills.generated.ts` is regenerated; backend tests and typecheck pass.
- [ ] ADR-0025, `docs/claude-ai.md` and the site's connector card are updated when behaviour changes.
