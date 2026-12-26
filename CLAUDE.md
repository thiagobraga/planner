# Agent Instructions

`AGENTS.md`, `GEMINI.md`, and `.github/copilot-instructions.md` are symlinks to `CLAUDE.md`. To change these instructions, edit `CLAUDE.md`; never replace a symlink with a regular file.

## Project

Planner is a task manager with a paper-journal aesthetic. `api/` (Express, PostgreSQL, Redis, MCP server), `app/` (React, Vite) and `site/` (marketing) are separate npm packages (Node 24 or newer, set in `engines`). Auth: browsers use opaque server-side sessions (HttpOnly cookie plus CSRF double-submit); scripts and agents use personal API tokens (`Authorization: Bearer plnr_...`) or OAuth access tokens.

## Rules

- **Report only your own work.** Never mention files or changes you did not make, in summaries, commit reports or questions, not even to say you left them out. Check status with `git status --short -- <your paths>`, so other changes never show up.
- **Read before editing.** Inspect definitions, trace dataflows, check all callers before changing a signature. Keep searches and log output narrow.
- **First principles.** Understand the root requirement; state assumptions, ask when ambiguous. Simplest working solution, no premature abstraction.
- **Surgical changes.** Change only what the task needs. Mention unrelated problems, don't fix them.
- **No em dashes, no AI slop** in code, comments, docs, commits or chat. Use `-`. No filler, flattery, recaps, emojis or unsolicited next steps.
- **Keep docs current** when a change affects `README.md`, `DESIGN.md`, `CLAUDE.md` or `docs/`.

## Data and security

- Never silently overwrite or delete user data. Validate inputs, handle conflicts explicitly, keep interrupted or failed operations recoverable. Production migrations stay backward-compatible.
- Enforce authentication and authorization on every interface, checking each session or token against the database; prevent injection, path traversal, CSRF, credential exposure and unintended remote access.
- Secrets live in environment variables. Store passwords as Argon2id hashes and random tokens as SHA-256 hashes; never put secrets in plain text in the database, logs, exports or client state. API, session and OAuth tokens are revocable credentials.

## Commands

```bash
cp .env.example .env          # fill POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, CORS_ORIGIN
docker compose up -d          # installs deps, runs migrations, starts api (4000) and app (5173)
bash .hooks/setup-hooks.sh    # once per clone; check with: git config --get core.hooksPath
```

Run `docker compose exec <svc> npm run <script>`:

| `<script>` | `<svc>` |
| ---------- | ------- |
| `build`, `lint`, `typecheck` (tests and E2E too), `test`, `coverage` | `api`, `app`, `site` |
| `test:e2e` (Playwright) | `app`, `site` |

**Heavy commands take turns.** Run `test`, `test:e2e`, `build`, `coverage` and `git push` through `planner queue run -- <command>`, so agents in other worktrees do not run theirs at the same time. A single test file or a lint does not need it. To queue the tests and go on working, use `planner queue test`; for another command, `planner queue add` ([docs/planner-cli.md](docs/planner-cli.md)).

Single test file: `docker compose exec <svc> npm exec vitest run src/path/to/file.test.ts`

`./planner` (repo root, linked into `~/.local/bin`) starts, stops, builds, opens and checks the stacks (`planner run`), manages a throwaway verification user (`planner verify`) and finds a free worktree host (`planner check host`). It drives the checkout that holds the current directory, so a worktree uses its own stack.

In-container API tests run against the dev database, not `planner_test`. Scope all test cleanup to rows the test created; never truncate.

Docker resources prefixed `planner` (including worktree stacks such as `planner-<slug>`) are disposable dev state. Remove the unused ones when asked to clean up.

`/etc/hosts` URLs for this project: `planner.local` (app, `/api`, `/socket.io`) and its prefixes `api.`, `site.`, `db.` (pgAdmin), `coverage.`. Local SSL via mkcert, served by Traefik on the `proxy` network.

## Architecture

Mutation flow:

1. Frontend calls REST through `app/src/api/client.ts` (barrel of domain modules; HTTP lives in `transport.ts`).
2. Route handler calls a service, the service writes to PostgreSQL.
3. Every mutation publishes an event: `tx.emit()` inside `runMutation`, otherwise `publishEvent()` after the write (`services/syncService.ts`).
4. Redis Pub/Sub feeds Socket.IO `"sync"` to `user:{userId}` and `collection:{collectionId}` rooms.
5. `useSync` invalidates React Query or patches a Zustand store.

Boundaries:

- Business logic lives in `api/src/services/`; route handlers stay thin. REST routes are under `/api/v1/`, registered in `routes/index.ts`; OAuth protocol endpoints sit at the root.
- Activity is written only through `recordActivity()`, never a raw `INSERT INTO activity_events`, so agent changes stay attributed.
- React Query holds server state, Zustand holds client state. Optimistic updates go through `stores/optimistic.ts` and roll back only on a real failure.
- A new user-facing capability should consider an MCP tool in `api/src/mcp/tools/`.

## Conventions

- Shared types go in `app/src/types/` or `api/src/types/`; a type used by one module may stay with it.
- Wire types (API request/response shapes) go in `api/src/contracts` and `app/src/contracts`: byte-identical, type-only; edit both, verify with `infra/scripts/ci/check-contracts.sh`.
- Comments only when they add what the code cannot say: a non-obvious why, an external constraint, or a complex block. Never narrate the code, keep commented-out code, or write notes that go stale when the code changes. If code needs a comment to be understood, rename or restructure it first. Fix lint and type errors instead of suppressing them.
- No backwards-compat shims for removed code; delete cleanly.
- Validate at system boundaries (user input, external APIs).
- Keep hand-written code files under 420 lines, aim for 300. Split a file when you touch it, no mass refactor. Tests, e2e, migrations and generated files are exempt. `infra/scripts/ci/check-line-limits.sh` enforces this in CI and pre-push.

[docs/coding-standards.md](docs/coding-standards.md) lists which standards a tool checks, which rely on review, and how to add a check.

## Design

`DESIGN.md` is the authority. Fix code that conflicts with it; ask before changing the design on purpose. Colour rules below describe the default themes; Nord Light and Nord Dark are documented exceptions.

- Lora is the default typeface; Playpen Sans and Hubballi are the other available user-selectable options. Monospace only for keyboard shortcuts and code. No other fonts.
- Warm cream background with a dotted grid, one brick-red accent (at most 10% of a screen), ink text. Never pure `#fff` or `#000`.
- Flat elevation: tint and 1px border, no shadow on cards (shadows only for overlays).
- 24px vertical rhythm.
- Accessible and responsive: semantic components, keyboard navigation, clear feedback; no clutter, needless nesting or duplicate components.

## Testing and verification

- Verify before claiming done: run the relevant tests, type checks, builds and integration checks. Report failures and anything unverified. Never claim a test passed without running it.
- TDD for every behavior change: failing test, make it pass, refactor. Regression test for every bug fix.
- Removing a feature is not a behavior to test: delete its code and its tests in the same commit, and add no test that it is gone. Test an absence only when a live condition causes it (closed modal, missing permission, old stored data). `npm run lint` fails when only tests use a module or export.
- Tests live next to the code as `*.test.ts(x)`; integration tests (real PostgreSQL and Redis, no mocked DB) are `*.integration.test.ts`; Playwright specs are `app/e2e/*.spec.ts`.
- In `app` tests, await async work inside `act()`, `waitFor` or `findBy*`; no "not wrapped in act(...)" warnings.
- UI changes: build, open the affected route in a browser, exercise the changed control, check console errors, and capture desktop and 390px views after the last build (a build clears `app/dist`). Save to `./app/dist/screenshots/*.png` and show them as clickable markdown links.
- PR evidence: post screenshots, GIFs or videos as a PR comment with `gh pr comment <n> --body-file <file> --attach "<path>#<alt text>"` (up to 50 files per command). First check `gh --version` is v2.99.0 or later; an older `gh` has no `--attach`, so ask the user to upgrade it and give the evidence paths instead. GitHub refuses images and GIFs over 10 MB: attach an MP4 instead. Check the posted comment renders every image once. On someone else's PR, ask first.

## Plans

Before a feature or non-trivial fix, write a plan: what changes from the user's side (behavior, flows, intent), a checklist of steps, and the files involved. Plans are never committed to the repo. A "card" or "task" the user mentions is a Planner card. Write plans and everything you put in Planner (titles, documents, subtasks, comments) in English, whatever language the user writes in; keep existing names such as `Concluído`. Use the first option that applies:

1. **Planner MCP tools available:** the plan is a Planner card. Follow [docs/planner-workflow.md](docs/planner-workflow.md).
2. **No Planner, GitHub available** (a remote and an authenticated `gh`): open a draft PR first and put the plan in its description. Tick the checklist as steps finish.
3. **Neither:** use your own plan mode or keep the checklist in the conversation. Get the user's approval before coding and keep the checklist current.

## Git

- **Only your own work.** Commit only what you changed, staging by explicit path (never `git add -A`, `git add .` or `git commit -a`). Include other changes only when the user explicitly asks to commit or push everything. If a file you must commit already had changes you did not make, ask first.
- Shortcuts mean the work of the current task, never the rest of the working tree: `gcm`, `gcms`, `gcmsg`, `gc` or `commit` commit; `gcmp`, `gcmsgp`, `gcm e p`, `gcp` or `commit and push` commit and push; `gp` pushes.
- Conventional Commits: `type(scope): summary`, lowercase imperative. Small commits per file or logical change.
- Branches `type/short-kebab-slug`, same convention for PR titles. If a harness assigns a generic branch name, push a semantic one and open the PR from it unless told to keep the assigned name.
- **Where to work.** Trivial change (docs, comments, config, copy; nothing to run) on a clean tree: work in the main checkout, branch from `origin/main`, commit, push, open the PR, return to the previous branch. Anything else, or a dirty tree: a worktree in `.worktrees/<slug>` and a draft PR before developing. In a fresh clone with no dev stack (cloud or mobile session), a branch is enough.
- **Dirty tree.** Never stash, reset or discard changes you did not make. To pull in a dirty main checkout, ask the user first.
- Each worktree has its own `.env` (`COMPOSE_PROJECT_NAME`, `APP_SUBDOMAIN`, ports) and `node_modules`. To start one, run the block in [docs/worktrees.md](docs/worktrees.md): `planner check host` picks its host (`a.planner.local` to `h.planner.local`) and the block starts the stack. Never tear one down unless asked, its PR was just merged by you, or `planner check host` does it.
- **Finish the PR.** A task is not done while its PR is a draft. Once the work is verified, the evidence is attached (when the change has any) and CI is green, run `gh pr ready <n>` without asking. Wait for CI with `gh pr checks <n> --watch`. Keep it a draft only when a check failed or could not run, or the user asked, and say why.
- **PR accepted.** "PR accepted" or "PR aceito" from the user means: merge that PR (`gh pr merge <n> --merge`), then do the cleanup below. Do not ask again. Never merge without those words or another explicit request to merge.
- **After merging a PR:** remove what that work left behind (its worktree, local branch, `planner-<slug>` containers and volumes) and complete its Planner card (status `Concluído`). Steps in [docs/worktrees.md](docs/worktrees.md) and [docs/planner-workflow.md](docs/planner-workflow.md).
- Every commit body ends with the trailer for the model that wrote it, on the last line:
  - Claude Code: `Co-Authored-By: Claude <model> <noreply@anthropic.com>`
  - Codex: `Co-Authored-By: Codex <model> <codex@openai.com>`
  - Gemini: `Co-Authored-By: Gemini <model> <noreply@google.com>`
  - GitHub Copilot CLI: `Co-Authored-By: Copilot <model> <copilot@github.com>`
  - OpenCode: `Co-Authored-By: OpenCode <model> <noreply@opencode.ai>`
  - Antigravity: `Co-Authored-By: Antigravity <model> <noreply@antigravity.ai>`

## Read only when the task matches

- [docs/architecture.md](docs/architecture.md): before changing a service, hook, store or route and you need its responsibility.
- [docs/api.md](docs/api.md): before adding or calling an endpoint, or handling its errors.
- [docs/planner-workflow.md](docs/planner-workflow.md): before planning or starting a card (see Plans).
- [docs/realtime.md](docs/realtime.md): before touching sync events, sockets or contracts, adding a synced entity, or debugging a broken sync.
- [docs/migrations.md](docs/migrations.md): before adding or changing a database migration.
- [docs/mcp.md](docs/mcp.md): before adding or changing an MCP tool.
- [docs/coding-standards.md](docs/coding-standards.md): before adding or changing a lint rule, test gate or CI check.
- [docs/worktrees.md](docs/worktrees.md): before creating or removing a worktree, including SSL for a new host.
- [docs/planner-cli.md](docs/planner-cli.md): before changing `planner`, its VS Code tasks, `infra/scripts/dev/planner-check.sh`, `infra/scripts/dev/planner-verify.sh` or `infra/scripts/dev/queue/`, or when you verify a change in the browser.
- [docs/deploy.md](docs/deploy.md): before touching compose production files, deploy, backup or rollback.
