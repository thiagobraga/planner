# Agent Instructions

`AGENTS.md`, `GEMINI.md`, and `.github/copilot-instructions.md` are symlinks to this file. Edit only `CLAUDE.md` and never replace a symlink.

## Planner MCP (owner's tracker)

The owner tracks this project in Planner. Use these by default with the Planner MCP.

```
collectionId: 5a0f4e37-e825-49b0-8844-30e0acbc9510
collection: bulletplanner.org
parent: dev
```

## Project

Planner is a task manager with a paper-journal aesthetic (warm cream, Lora serif, dotted grid). Independent npm packages: `api/` (Express, PostgreSQL, Redis) and `app/` (React, Vite); `site/` is the marketing site. Real-time sync uses Socket.IO over Redis Pub/Sub. Browsers use opaque server-side sessions (HttpOnly cookie plus CSRF double-submit); scripts and agents use personal API tokens (`Authorization: Bearer plnr_...`).

## Rules

- **Read before editing.** Inspect exact definitions, trace dataflows and check all callers before changing a signature. Keep searches and log output narrow.
- **First principles.** Understand the root requirement, choose the simplest working solution, no premature abstraction.
- **No em dashes, no AI slop** in code, comments, docs, commits or chat. Use `-`. No filler, flattery, recaps, emojis or unsolicited next steps.
- **File size.** Keep hand-written code files under 420 lines, aim for 300. Split a file when you touch it, no mass refactor. Tests, e2e, migrations and generated files are exempt. `scripts/check-line-limits.sh` enforces this in CI and pre-push.
- **Isolation.** If asked to write code with no spec or plan, ask first whether to use a worktree or a branch.
- **Verify before claiming done.** Run the relevant tests, type checks, builds and integration checks. Report failures and anything unverified. Never claim a test passed without running it.
- **Keep docs current** when a change affects `README.md`, `DESIGN.md`, `CLAUDE.md`, `docs/` or `.specs/`.

## Commands

```bash
cp .env.example .env          # fill POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, CORS_ORIGIN
docker compose up -d          # installs deps, runs migrations, starts api (4000) and app (5173)
bash .hooks/setup-hooks.sh    # once per clone; check with: git config --get core.hooksPath
```

| Command | What it does |
| ------- | ------------ |
| `docker compose exec api npm run build` / `app` | Build |
| `docker compose exec api npm run lint` / `app` | Lint |
| `docker compose exec api npm run typecheck` | Type-check API (app: `build` runs `tsc -b`) |
| `docker compose exec api npm test` / `app` | Tests (Vitest) |
| `docker compose exec api npm exec vitest run src/path/to/file.test.ts` | Single test file (same for `app`) |
| `docker compose exec app npm run test:e2e` | Playwright E2E |

In-container API tests use the container's `DATABASE_URL`, which is the dev database, not `planner_test`.

Hosts (Traefik, `proxy` network, add to `/etc/hosts`): `planner.local` (app, `/api`, `/socket.io`), `api.planner.local`, `site.planner.local`, `db.planner.local` (pgAdmin), `coverage.planner.local`.

## Architecture

Mutation flow:

1. Frontend calls REST through `app/src/api/client.ts`.
2. Route handler calls a service, the service writes to PostgreSQL.
3. Every mutation publishes an event: `tx.emit()` inside `runMutation`, otherwise `publishEvent()` after the write (`services/syncService.ts`).
4. Redis Pub/Sub feeds Socket.IO `"sync"` to `user:{userId}` and `collection:{collectionId}` rooms.
5. `useSync` invalidates React Query or patches a Zustand store.

Boundaries:

- Business logic lives in `api/src/services/`; route handlers stay thin. Routes are under `/api/v1/`, registered in `routes/index.ts`.
- Activity is written only through `recordActivity()`, never a raw `INSERT INTO activity_events`, so agent changes stay attributed.
- React Query holds server state, Zustand holds client state. Optimistic updates go through `stores/optimistic.ts` and roll back only on a real failure.
- `api/src/contracts` and `app/src/contracts` are byte-identical, type-only wire types.
- A new user-facing capability should consider an MCP tool in `api/src/mcp/tools/`.

## Conventions

- TypeScript strict; no `any` without justification.
- Interfaces and types live in dedicated files under `app/src/types/` or `api/src/types/`.
- Comments only for non-obvious why, never what.
- No backwards-compat shims for removed code; delete cleanly.
- Validate at system boundaries (user input, external APIs).
- Node 24 or newer.

## Design

`DESIGN.md` is the authority. Fix code that conflicts with it, and ask before changing the design on purpose.

- Lora serif only, no sans-serif.
- Warm cream background, one brick-red accent (at most 10% of a screen), ink text. Never blue as primary, never pure `#fff` or `#000`.
- Flat elevation: tint and 1px border, no shadow on cards (shadows only for overlays).
- 24px vertical rhythm.
- Accessible and responsive: semantic components, keyboard navigation, clear feedback; no clutter, needless nesting or duplicate components.

## Testing and verification

- TDD for every behavior change: failing test, make it pass, refactor. Regression test for every bug fix.
- Unit tests, real DB/Redis integration tests (no mock-DB pattern) and Playwright E2E.
- Await async work inside `act()`, `waitFor` or `findBy*`; no "not wrapped in act(...)" warnings.
- UI changes: build, open the affected route in a browser, exercise the changed control, check console errors, and capture desktop and 390px views. Save to `./app/dist/screenshots/*.png` and show them as clickable markdown links.

## Data and security

- Never silently overwrite or delete user data. Validate inputs, handle conflicts explicitly, keep interrupted or failed operations recoverable. Production migrations stay backward-compatible.
- Enforce authentication and authorization on every interface, checking each session or token against the database; prevent injection, path traversal, CSRF, credential exposure and unintended remote access.
- Secrets live only in environment variables or as Argon2id hashes, never in plain text, logs, exports or client state. API, session and OAuth tokens are revocable credentials.

## Specs

In plan mode, create `.specs/yyyy-mm-dd-<kebab-slug>/plan.md`: a readable description of what the feature does from the user's side (behavior, flows, intent), a short checklist (`[ ]`, `[~]`, `[x]`) updated as work progresses, and a **Relevant Files** section.

## Git

- Conventional Commits: `type(scope): summary`, lowercase imperative. Small commits per file or logical change.
- Branches `type/short-kebab-slug`, same convention for PR titles. If a harness assigns a generic branch name, push a semantic one and open the PR from it unless told to keep the assigned name.
- Worktrees go in `.worktrees/<slug>`, each with its own `.env` (`COMPOSE_PROJECT_NAME`, `APP_SUBDOMAIN`, ports) and `node_modules`. Open a draft PR before developing. Never tear one down unless asked.
- Every commit body ends with the trailer for the model that wrote it:
  - Claude Code: `Co-Authored-By: Claude (<model>) <noreply@anthropic.com>`
  - Codex: `Co-Authored-By: Codex (<model and effort>) <codex@openai.com>`
  - GitHub Copilot CLI: `Co-Authored-By: Copilot (<model and effort>) <copilot@github.com>`
  - OpenCode: `Co-Authored-By: OpenCode (<model and effort>) <noreply@opencode.ai>`
  - Antigravity: `Co-Authored-By: Antigravity (<model and effort>) <noreply@antigravity.ai>`

## Read when needed

- [docs/architecture.md](docs/architecture.md): before changing a service, hook, store or route and you need its responsibility.
- [docs/api.md](docs/api.md): before adding or calling an endpoint, or handling its errors.
- [docs/realtime.md](docs/realtime.md): before touching sync events, sockets or contracts.
- [docs/worktrees.md](docs/worktrees.md): before creating or removing a worktree, including SSL for a new host.
- [docs/deploy.md](docs/deploy.md): before touching compose production files, deploy, backup or rollback.
