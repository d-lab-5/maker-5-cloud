# claude.ai and maker5

claude.ai reaches an organisation's stock through the MCP server in the cloud, as the person signed in. See ADR-0025 in maker-5-shared for the decision, and `skills/maker5-build-mcp/SKILL.md` for how it is built.

## Adding the connector

1. On the site: **Settings → claude.ai**. Copy the connector's URL, `https://<function-url>/mcp`. Each environment has its own: stage's for stage, production's for production.
2. In claude.ai: **Settings → Connectors → Add custom connector**. Paste the URL and add it. Leave the advanced settings empty.
3. **Connect.** maker5's sign-in page opens. Sign in with your maker5 account, with two-step sign-in if you have it set up.
4. **Download the skill** from the same card (`/skills/maker5-supplier-mail.zip`). Upload it in claude.ai: **Customize → Skills → Upload a skill**, then switch it on.
5. Connect **Gmail** in claude.ai too, and type `maker5 hello` in a chat.

On a Team or Enterprise plan, an owner can add the connector once for the organisation. Each person still signs in as themselves.

## If claude.ai doesn't register itself

The server answers claude.ai's dynamic client registration with its one public client. If that ever fails, add the connector with the client id from the deployment's outputs (`custom.mcp_client_id` in `amplify_outputs.json`), and leave the client secret empty.

## What it can and can't do

| It can | It can't |
|---|---|
| read the organisation's articles, boxes, codes, expected orders and the intake, with its photos | receive or adjust stock |
| check an order mail's lines against the stock | accept an article, check in a part |
| add an order's lines as expected | delete anything, mint codes |
| propose new articles and datasheets, and say what an intake item is | edit the catalogue, accept a datasheet |
| put a shop's number on an article | manage organisations or edges |
| set an article's connectors (admins, with two-step sign-in) | |

Whatever it adds waits for a person on the site:
- lines on the Intake tab;
- proposed articles and datasheets on Materials;
- what an intake item is, on the Intake tab, until an admin checks it in.

## Ending a person's claude.ai access

claude.ai keeps the person's sign-in for up to 30 days (the refresh token). To end it sooner, in this order:

1. **The person disconnects maker5** in claude.ai: Settings → Connectors → maker5 → Disconnect. claude.ai drops its tokens, and the next use asks for a sign-in again.
2. **If they can't** (a lost laptop, a shared account): an operator signs the person out everywhere. `aws cognito-idp admin-user-global-sign-out --user-pool-id <pool> --username <user>`. This revokes every refresh token of theirs: on the site and in claude.ai. The access token still in claude.ai's hands stays valid for its last hour at most, and only for what the person may do.
3. **If the account itself is at risk:** an operator turns the person off on Settings → Operator · people (Cognito `AdminDisableUser`). Turn them on again once their password and two-step sign-in are new.

What a chat can do in that hour is what ADR-0025 allows: read, add expected lines, propose articles and datasheets, and say what an intake item is. Never receive, check in or delete.

## Checking a deployment

```bash
URL=https://<function-url>
curl -s $URL/.well-known/oauth-protected-resource | jq .
curl -s $URL/.well-known/oauth-authorization-server | jq .registration_endpoint
curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/mcp      # 401
curl -s -D - -o /dev/null -X POST $URL/mcp | grep -i www-authenticate
curl -s -X POST $URL/register -H 'content-type: application/json' \
  -d '{"redirect_uris":["https://claude.ai/api/mcp/auth_callback"]}' | jq .client_id
curl -s -X POST $URL/register -H 'content-type: application/json' \
  -d '{"redirect_uris":["https://example.org/cb"]}' | jq .error     # invalid_redirect_uri
```
