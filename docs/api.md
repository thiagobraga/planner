# API reference

**Base URL:** `/api/v1`
**Auth:** session cookie plus `X-XSRF-TOKEN` on writes (browser), or `Authorization: Bearer plnr_...` (API token, no CSRF). Everything except `/auth/register`, `/auth/login`, `/auth/reset-password*` and `/health` needs one of them. API tokens are created in Settings > Integrations and cannot reach `/api-tokens`, `/oauth`, `/account` or `/admin`. OAuth access tokens (hosted MCP clients) work only on `/mcp`.
**Error shape:** `{ error: { code: string, message: string, details?: unknown } }`

Route files are in `api/src/routes/`, aggregated by `routes/index.ts`; `/auth` is mounted in `index.ts`. Read the route file for exact paths.

```
POST   /auth/register | /auth/login | /auth/logout | /auth/reset-password | /auth/reset-password/confirm
GET    /auth/me

GET/POST          /tasks
PATCH/DELETE      /tasks/:id
POST              /tasks/:id/complete | /tasks/:id/reopen
POST              /tasks/:id/postpone   (recurring tasks: skip to the next occurrence)
PATCH             /tasks/:id/reorder
GET               /tasks/:id             (task, ancestors root first, all descendants incl. completed)
GET/PUT           /tasks/:id/document    (PUT { content, baseRevision })
POST              /imports/markdown/preview | /imports/markdown
DELETE            /imports/:manifestId   (undo)

GET               /daily/:from/:to       (YYYY-MM-DD, max 42 days; overdue plus one entry per day)
GET               /views/inbox | /views/collection/:id

/collections /labels /sections /statuses /filters /reminders /comments
/habits /habit-groups /saved-colors
GET               /search?q=
GET               /dates/parse
GET/PATCH         /preferences
GET               /activity?collection_id=&cursor=&token_id=&source=token
GET/DELETE        /account/export | /account   (session only)
GET/POST/DELETE   /api-tokens                  (session only)
POST              /mcp                         (API or OAuth token; stateless Streamable HTTP MCP)
GET/POST          /oauth/requests/:id[/decision]   GET/DELETE /oauth/grants   (session only)
/admin/users  /admin/stats                     (session and admin only)
```

Outside `/api/v1` (OAuth 2.1 for MCP clients; issuer is `PUBLIC_BASE_URL`, default `CORS_ORIGIN`):

```
GET  /.well-known/oauth-authorization-server
GET  /.well-known/oauth-protected-resource/api/v1/mcp
GET  /api/oauth/authorize
POST /api/oauth/token | /api/oauth/register | /api/oauth/revoke
```

## Conflicts

- `PUT /tasks/:id/document`: 409 `DOCUMENT_CONFLICT` with `details[0].current`; 400 `VALIDATION_ERROR` with the offending path.
- `PATCH /tasks/:id` or MCP `update_task` notes on a task that has a document: 409 `DOCUMENT_EXISTS`.
- `POST /imports/markdown`: 201, or 200 for an identical retry; 409 `IMPORT_SOURCE_CHANGED`.
