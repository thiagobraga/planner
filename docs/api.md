# API reference

**Base URL:** `/api/v1`
**Auth:** session cookie plus `X-XSRF-TOKEN` on writes (browser), or `Authorization: Bearer plnr_...` (API token, no CSRF). Everything except `/auth/register`, `/auth/login`, `/auth/reset-password*` and `/health` needs one of them. API tokens are created in Settings > Integrations and cannot reach `/api-tokens`, `/oauth`, `/account`, `/calendar` or `/admin`. OAuth access tokens (hosted MCP clients) work only on `/mcp`.
**Error shape:** `{ error: { code: string, message: string, details?: unknown } }`

Route files are in `api/src/routes/`, aggregated by `routes/index.ts`; `/auth` is mounted in `index.ts`. Read the route file for exact paths.

Non-obvious routes:

- `POST /tasks/:id/complete`, `/reopen` and `/postpone` (recurring tasks: skip to the next occurrence); `PATCH /tasks/:id/reorder`.
- `GET /tasks/:id`: the task with its times, recurrence, labels and custom field values; its collection (name, color) and section; its ancestors (root first) and all descendants, completed included.
- `GET/PUT /tasks/:id/document`: `PUT { content, baseRevision }`.
- `GET /custom-fields`: every field you can use; `?collectionId=` returns what that collection offers (its own fields plus your personal ones, minus those with the same name). `POST /custom-fields`, `PATCH` and `DELETE /custom-fields/:id`.
- `PUT /tasks/:id/fields/:fieldId` with `{ value, url? }` and `DELETE` on the same path change one value and return the full task. `PUT` replaces the link too: without `url`, the old one is cleared. Every task carries its values in `fields`.
- `POST /imports/markdown/preview` and `/imports/markdown`; `DELETE /imports/:manifestId` undoes an import.
- `GET /daily/:from/:to`: `YYYY-MM-DD`, max 42 days; overdue plus one entry per day.
- `GET /views/inbox` and `/views/collection/:id`.
- Board requests (`?columns=`) on these views and on Daily give each row `progress`: done and total leaf tasks below it, completed included.
- `GET /activity?collection_id=&cursor=&token_id=&source=token`.
- `POST /mcp`: API or OAuth token; stateless Streamable HTTP MCP; 2 MB body, 600/min per credential.
- Session only: `/account` (`GET /account/export`, `DELETE /account`), `/calendar` (below), `/api-tokens`, `/oauth/requests/:id[/decision]`, `/oauth/grants`. Session and admin only: `/admin/users`, `/admin/stats`.

Outside `/api/v1` (OAuth 2.1 for MCP clients; issuer is `PUBLIC_BASE_URL`, default `CORS_ORIGIN`):

```
GET  /.well-known/oauth-authorization-server
GET  /.well-known/oauth-protected-resource/api/v1/mcp
GET  /api/oauth/authorize
POST /api/oauth/token | /api/oauth/register | /api/oauth/revoke
```

## Custom fields

Shapes are in `contracts/customField.ts`.

- **Scope:** a field belongs to a user or to a collection, and that never changes through the API. Anyone in the collection manages its fields. Others see a personal field on shared tasks, but only its owner changes it.
- **Links:** the server resolves `href`, so clients never build one. The value's own `url` wins, then the field's `linkTemplate`, then the value itself when it is a web address (`display` is then only the host). Only `http` and `https`, without credentials. `{value}` is allowed only after the host and is URL-encoded except for `/`. A resolved link over 8192 characters is dropped.
- **Limits:** 50 fields per scope, name 60, value 500, links 2048 characters. Names and values are one line.
- **Errors:** 404 for a field or task you cannot reach, 409 `CONFLICT` for a name already used in the scope, 400 `VALIDATION_ERROR` for a bad link or for a new value from another collection's field.
- **Moves and deletes:** a moved task keeps its values and their field. Deleting a collection turns its fields still used by tasks elsewhere into personal fields of its owner. Deleting an account copies such fields into the collections where other people's tasks now are; the user's personal fields go with the account, as labels do. Removing a collaborator splits shared fields: their personal fields on the collection's tasks become the collection's, and the collection's fields on tasks they moved to their own collections become theirs.
- **Export:** `GET /account/export` has `customFields` and `taskFieldValues`.

## Google Calendar

Shapes are in `contracts/calendar.ts`. Settings and the redirect URI are in [deploy.md](deploy.md#google-calendar-sync).

- `GET /calendar`: `available` is false when the server has no Google settings.
- `POST /calendar/connect` returns `{ url }`: open it in the same tab. Google sends the browser to `GET /calendar/google/callback`, which goes on to `/settings/integrations?calendar=<result>`, or to `/login` without a session.
- `GET /calendar/counts`: how many items each choice sends, also before syncing starts.
- `POST /calendar/start` `{ calendarName, syncEvents, syncTasks, syncNotes }` creates the calendar and queues the dated items, back to 30 days ago. `PATCH /calendar` changes the three choices.
- `POST /calendar/recreate`: only in status `calendar_missing`. Makes a new calendar with the same name and sends everything to it.
- `POST /calendar/retry` ends every wait and tries the items in `failedItems` again.
- These writes return the new `CalendarState`. Other tabs get it as a `calendar_connection` sync event, which the sync also sends while it works, at most once a second.
- `POST /calendar/disconnect` `{ deleteCalendar? }` always removes the connection. `revoked: false` means that Google did not confirm, so the user should also remove Planner in their Google account.
- **Errors:** 503 `CALENDAR_NOT_CONFIGURED`, 404 without a connection, 409 `CALENDAR_ALREADY_STARTED` (`start` after the setup, `recreate` when no calendar is missing), 409 `CALENDAR_NEEDS_RECONNECT`, 502 `GOOGLE_UNAVAILABLE`.

## Conflicts

- `PUT /tasks/:id/document`: 409 `DOCUMENT_CONFLICT` with `details[0].current`; 400 `VALIDATION_ERROR` with the offending path.
- `PATCH /tasks/:id` or MCP `update_task` notes on a task that has a document: 409 `DOCUMENT_EXISTS`.
- `POST /imports/markdown`: 201, or 200 for an identical retry; 409 `IMPORT_SOURCE_CHANGED`.
