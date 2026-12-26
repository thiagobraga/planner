# Architecture

What each service, hook and store is for. File names are easy to list; this records the responsibility and the invariant behind each one.

## Backend (`api/src/`)

- `index.ts`: Express and Socket.IO on one HTTP server; applies auth and CSRF globally.
- `middleware/auth.ts`: session cookie first, else a bearer: `plnr_oat_...` OAuth access token (MCP endpoint only) or `plnr_...` API token. All are DB-checked and revocable. Sets `req.authMethod` (`session`, `token`, `oauth`).
- `middleware/csrf.ts`: double-submit CSRF for cookie sessions; skipped for token and OAuth requests.
- `middleware/requireScope.ts`: `enforceTokenScope` (read-only tokens cannot write), `requireSession` (keeps tokens and OAuth off `/api-tokens`, `/oauth`, `/account`, `/calendar`, `/admin`).
- `middleware/errorHandler.ts`: `AppError` vs generic; returns `{ error: { code, message, details? } }`.

### Services

- `syncService.ts`: `publishEvent()` is the single broadcast entry point.
- `mutationRunner.ts`: `runMutation(tx => ...)`: one transaction for the write and `tx.recordActivity()`; `tx.emit()` events publish after COMMIT.
- `activityService.ts`: `recordActivity()` is the only writer to `activity_events` and stamps the acting token or grant from the request context.
- `authService.ts`: register and login, Redis rate limit of 10 attempts per 15 min.
- `sessionService.ts`: opaque session tokens (SHA-256 hashed), idle and absolute expiry.
- `apiTokenService.ts`: personal API tokens, max 20 active per user.
- `oauthService.ts`: OAuth for hosted MCP clients: dynamic registration, consent, grants, single-use codes, rotating refresh tokens (reuse revokes the grant). Handlers are in `oauth/router.ts` and `oauth/provider.ts`, mounted outside `/api/v1`.
- `taskService.ts` and `task/`: CRUD, completion, recurrence, moves, ordering, claims.
- `dailyService.ts`: `getDailyView(userId, from, to)`, the one range query behind every Daily view and the MCP `get_today` / `get_upcoming` tools. SQL is in `repositories/dailyRepository.ts`.
- `viewService.ts`: inbox and collection views.
- `documentService.ts` and `document/`: rich task documents: revision 0 is seeded from the plain description, saves are compare-and-swap and re-derive `tasks.description` in the same transaction. `validate.ts` and `schema.ts` hold the node allowlist.
- `import/`: Markdown spec import (`importJobs.ts` runs background batches, state in Redis): dry-run preview, one-transaction apply with an `import_manifests` row, exact retry returns the earlier import, undo deletes only unchanged tasks.
- `filterService.ts` and `filterEvaluator.ts`: saved filters over the Peggy DSL.
- `statusService.ts`: task statuses (defaults, delete and shared checks in `status/`); `completionSync.ts` reconciles completion with the collection's completion status.
- `customFieldService.ts` and `customField/`: custom fields, their values on tasks and safe links (`link.ts`). `task/attach.ts` adds labels and fields to every task the API returns; use it instead of reading either alone.
- `googleCalendar/`: one-way sync to a calendar Planner creates in the user's Google account. `connect.ts` runs the OAuth flow, `connection.ts` reads and removes the connection, `choices.ts` starts syncing and changes what is sent, `client.ts` is the only caller of Google. A trigger on `tasks` fills `google_calendar_queue`, so no writer has to know about the sync. `worker.ts` runs in every API process each 5 seconds and compares each queued task with the event last sent (`google_calendar_links.base`); `queue.ts` holds its SQL and `mapping.ts` turns a task into an event. A 2-minute lease per connection keeps two processes from sending the same item. The link is saved before its event is created, so a crash never duplicates an event or leaves one behind.
- `emailService.ts`: Resend wrapper; prints reset links to the console when `RESEND_API_KEY` is unset.

### Other

- `db/pool.ts`: PostgreSQL pool, max 20. `db/redis.ts`: three clients: `redisClient` (general and rate limits), `redisPubClient`, `redisSubClient`.
- `parsers/`: Peggy filter DSL and date parsers. `engines/recurrenceEngine.ts`: daily to yearly recurrence.
- `mcp/`: MCP server. `server.ts` builds a per-request `McpServer` (write tools only for write tokens), `tools/*` call services directly (`confirm.ts` gates deletes), `resolve.ts` maps names and natural dates in the user's timezone, `format.ts` renders task lines ending in `id:<uuid>`.

## Frontend (`app/src/`)

- `contexts/AuthContext.tsx`: auth source of truth and socket lifecycle. `register()` creates no session and chains into `login()`.
- `api/client.ts`: re-exports the per-domain fetch modules; base `/api/v1`, auto-logout on 401. `api/queryClient.ts`: staleTime 60s, 1 retry.
- `hooks/useSync.ts`: subscribes to `"sync"`.
- `hooks/useDailyTasks.ts`: one Daily range (`['daily', from, to]`). `utils/viewRange.ts` resolves the Layout, Style and Range model; `utils/dailyRange.ts` maps `/daily/<layout>` and redirects old slugs.
- `components/toolbar/`: `PageToolbar` (title row on desktop, bar above the navbar on phones). `useDailyView.ts` and `useBoardPreferences.ts` hold per-page view state saved in preferences.
- `hooks/usePageShortcuts.ts` with `stores/pageShortcutsStore.ts`: the page on screen answers the `view:*` shortcuts.
- `components/collections/CollectionsSidebar.tsx` with `stores/collectionsSidebarStore.ts`: the collection tree over any screen. The Collections page registers its split and delete handlers in the store.
- `hooks/useCalendarConnection.ts` with `components/settings/CalendarSyncSection.tsx`: Google Calendar in Settings > Integrations. `AppShell` puts each `calendar_connection` sync event in the cache, so the section follows the worker without a refetch. Calendar calls never enter the offline queue.
- `hooks/shortcuts.ts`: pure chord-aware matcher. `hooks/keySequence.ts`: multi-key sequences (`wasd` toggles debug mode).
- `hooks/useBackTwiceToExit.ts` with `components/BackExitToast.tsx`: in the installed Android app, a copy of the first history entry lets Back ask once before it leaves.
- `stores/optimistic.ts`: `runOptimistic`, `applyOptimistic`, `revertOptimistic`: undoes only its own change, only on real failure, no timer.
- `components/detail/`: task detail panel. `TaskDetailHost` reads `?task=<id>` and lazy-loads the Tiptap editor. `stores/taskDetailStore.ts` is the imperative bridge (open, close, focus return, unsaved-draft guard). `utils/detailOpen.ts` decides which clicks and keys open it.
- `hooks/useNaturalInputDraft.ts`: draft of a task, new or being renamed, typed as text. `utils/naturalInputParser.ts` recognises the fields (one table of kinds, in order of precedence); `api/naturalInputCreate.ts` creates the task and holds the rule that typed values win over the place's defaults. `api/typedLabels.ts` and `api/typedCollection.ts` turn typed names into ids and create the ones that do not exist, before the task is saved. Started from an existing title, the draft recognises only what is typed during the edit.
- `components/naturalInput/NaturalInputField.tsx`: the text field for a task, new or being renamed. It owns the draft, tints the recognised words (`NaturalInputHighlight`), shows them in the slot row (`NaturalInputChipRow`) and hands the submission to the surface around it, which saves it.
- Where a new task is typed, each surface passes its place as defaults to `createTaskFromDraft`, and keeps the row only if the created task belongs there:
  - `components/TaskAddInput.tsx`: the add line of lists and notebook columns. `components/board/BoardCardComposer.tsx`: the new card of card columns. `components/detail/DocumentTaskComposer.tsx`: a new subtask.
  - `components/TaskTitleEditor.tsx`: the title of a row being edited. A row not saved yet goes to `onCreateRow`, an existing one to `onEditCommit`.
  - `hooks/useListTaskCreate.ts` (Inbox and collection lists), `hooks/useDailyTaskCreate.ts` (Daily) and `components/board/CollectionBoard.tsx` create the task and settle its row.
- Where an existing title is edited, `api/naturalInputUpdate.ts` saves it and the surface puts the row where the answer says:
  - `hooks/useTitleEdit.ts`: `onEditCommit` of every list. The boards wrap it to show the row in the column it lands in (`components/board/CollectionBoard.tsx`, `hooks/useDailyColumns.ts`).
  - `components/detail/DetailTitle.tsx`: the title in the detail panel. `TaskDetailPanel` saves it and refreshes the lists behind it.
- `hooks/useDocumentDraft.ts`: 800ms debounced save on `baseRevision`; a 409 keeps the draft; remote updates never replace a dirty draft.

### State layers

| Layer            | Tool                   | Scope                           |
| ---------------- | ---------------------- | ------------------------------- |
| Server cache     | React Query            | API data                        |
| Optimistic local | `stores/optimistic.ts` | Mutations before server confirm |
| Global client    | Zustand (`stores/`)    | Selection, detail panel, UI     |

### Routes

`App.tsx` is the source. `AppShell` wraps logged-in routes (top bar, keyboard dispatch, QuickAdd and Search). `/daily` redirects to the last used layout and `/` and `/today` redirect to it. `/styleguide` and `/admin/*` are admin only. Logged-out pages use `components/AuthShell.tsx`; `/login` honors a same-origin `?next=`, and `/oauth/consent` uses the same shell but requires login.

## Database

PostgreSQL 18. Migration rules are in `docs/migrations.md`; read the migrations for the schema. `collections` was renamed from `projects`; MCP and UI text may still say "project".
