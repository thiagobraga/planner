# Integrations and MCP

Settings > Integrations mints personal API tokens. A token works as `Authorization: Bearer plnr_...` on the REST API and on the MCP endpoint, until revoked.

## Sub-features

- `token-mint` creates a token (name, `Read & write` scope) and shows the secret once.
- `token-use` creates a task over REST with the bearer; the task shows in Inbox.
- `token-mcp` calls an MCP tool at `/api/v1/mcp`.
- `token-revoke` revokes the token; the next bearer call returns 401.

## How to get to it (user POV)

- `Planner menu` button, then Settings, then Integrations (`/settings/integrations`).

## Driving it with Playwright MCP

Preconditions: baseline; `/settings/integrations` shows `No tokens yet.`

- **Mint.** Click `New token`, fill the placeholder `e.g. Claude Desktop on laptop` with `Verify agent`, click `Read & write`, click `Create token`. `textbox "API tokens"` has a value starting `plnr_`; region `Connect an AI agent` shows `/api/v1/mcp`. Save the value with `browser_evaluate` and `filename` to a temp file under `app/dist`, read it from there, delete it after revoke. Click `Done`.
- **Use over REST.** `curl -sk -X POST https://<host>/api/v1/tasks -H "Authorization: Bearer <token>" -H 'Content-Type: application/json' -d '{"title":"Filed by verify agent"}'` returns 201. Open `/inbox`; the title is visible.
- **Use over MCP.** `curl -sk -X POST https://<host>/api/v1/mcp -H "Authorization: Bearer <token>" -H 'Accept: application/json, text/event-stream' -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_inbox","arguments":{}}}'` returns 200 with `result.content[0].text` listing the task.
- **Revoke.** Click `Revoke`, then `Revoke` in the `dialog`. `No tokens yet.` returns. The same bearer call to `/api/v1/views/inbox` now returns 401.
- **Check storage.** `SELECT a.name, a.revoked_at IS NOT NULL, a.token_prefix, a.token_hash FROM api_tokens a JOIN users u ON u.id=a.user_id WHERE u.email='<test user email>'`. Only the short prefix and the hash are stored, never the full secret.
- **Proof.** Screenshot after `Done` and after revoke, at 1280 and 390. Never screenshot while the secret is visible: evidence goes to the PR.

## Gotchas

- Snapshots and click results print the secret while it is on screen. Revoke the token before the run ends.
- The secret is shown only once. Do not write it to the evidence dir or into a report.
- API tokens cannot reach `/account`, so cleanup always uses the session from `register`, never the token.
