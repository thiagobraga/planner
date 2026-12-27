<h1 align="center">
  <img src="app/public/images/logo/logo-128x128.png" alt="Planner" width="96">
  <br>
  Planner
</h1>
<p align="center">
  Beautiful and easy-to-use Bullet Journal task management
</p>

<p align="center">
  <img src="https://img.shields.io/badge/%E2%80%8B-React-f5f0e8?style=flat&logoColor=f5f0e8&logo=react" alt="React">
  <img src="https://img.shields.io/badge/%E2%80%8B-TypeScript-f5f0e8?style=flat&logo=typescript&logoColor=f5f0e8" alt="TypeScript">
  <img src="https://img.shields.io/badge/%E2%80%8B-Tailwind-f5f0e8?style=flat&logoColor=f5f0e8&logo=tailwindcss" alt="Tailwind">
  <img src="https://img.shields.io/badge/%E2%80%8B-Vite-f5f0e8?style=flat&logoColor=f5f0e8&logo=vite" alt="Vite">
  <br>
  <img src="https://img.shields.io/badge/%E2%80%8B-Docker-f5f0e8?style=flat&logoColor=f5f0e8&logo=docker" alt="Docker">
  <img src="https://img.shields.io/badge/%E2%80%8B-PostgreSQL-f5f0e8?style=flat&logoColor=f5f0e8&logo=postgresql" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/license-MIT-f5f0e8?style=flat" alt="MIT License" />
  <br>
  <img src="https://github.com/thiagobraga/planner/actions/workflows/ci.yml/badge.svg" alt="CI badge" />
  <img src="https://img.shields.io/github/stars/thiagobraga/planner?style=social" alt="GitHub repository stars" />
</p>

## About

Planner is a minimalist task manager inspired by the Bullet Journal. It supports daily planning, monthly organization, habit tracking, collections, tags and filters through a clean, distraction-free interface.

The design system is in [DESIGN.md](./DESIGN.md). Data flow is in [CLAUDE.md](./CLAUDE.md); services and real-time sync are in [docs/architecture.md](./docs/architecture.md) and [docs/realtime.md](./docs/realtime.md).

## Features

### Daily list

Plan day by day. Overdue tasks stay visible until you move or finish them, and every task keeps its collection. The View menu on the title row combines a layout (List or Columns), a style (Notebook or Cards) and a range (Today, This week, Next 7 days, Upcoming, Month, or 1-6 days and 1-3 weeks on Columns).

<p align="center">
  <img src=".github/assets/daily-list-desktop-light.png" alt="Daily list on desktop, light theme" height="350">
  <img src=".github/assets/daily-list-mobile-light.png" alt="Daily list on mobile, light theme" height="350">
</p>

<p align="center">
  <img src=".github/assets/daily-list-desktop-dark.png" alt="Daily list on desktop, dark theme" height="350">
  <img src=".github/assets/daily-list-mobile-dark.png" alt="Daily list on mobile, dark theme" height="350">
</p>

### Daily columns

One column per day, as notebook lists or cards. Drag tasks between days to reschedule.

<p align="center">
  <img src=".github/assets/daily-kanban-desktop-light.png" alt="Daily Kanban on desktop, light theme" height="350">
  <img src=".github/assets/daily-kanban-mobile-light.png" alt="Daily Kanban on mobile, light theme" height="350">
</p>

<p align="center">
  <img src=".github/assets/daily-kanban-desktop-dark.png" alt="Daily Kanban on desktop, dark theme" height="350">
  <img src=".github/assets/daily-kanban-mobile-dark.png" alt="Daily Kanban on mobile, dark theme" height="350">
</p>

### Habits

Log habits on a calendar, group them by time of day and watch the streaks build.

<p align="center">
  <img src=".github/assets/habits-desktop-light.png" alt="Habits on desktop, light theme" height="350">
  <img src=".github/assets/habits-mobile-light.png" alt="Habits on mobile, light theme" height="350">
</p>

<p align="center">
  <img src=".github/assets/habits-desktop-dark.png" alt="Habits on desktop, dark theme" height="350">
  <img src=".github/assets/habits-mobile-dark.png" alt="Habits on mobile, dark theme" height="350">
</p>

### Offline and real-time sync

Install Planner as an app on desktop, iOS or Android. It keeps working offline: edits are queued on your device and replayed in order when you reconnect. Changes show up live across your tabs and devices.

### Connect AI agents

Create a personal API token or approve a hosted client, and let Claude, Cursor or any [MCP](https://modelcontextprotocol.io) client read and update your tasks. See [MCP Server](#mcp-server).

## Installation

- Requires Docker and Docker Compose. Node 24+ is only needed outside Docker.
- Copy the env file and fill `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and `CORS_ORIGIN`:

  ```bash
  cp .env.example .env
  ```

- Start the stack (installs deps, runs migrations, serves api on 4000 and app on 5173):

  ```bash
  docker compose up -d
  ```

- Open [http://localhost:5173](http://localhost:5173).
- Optional, once per clone: `bash .hooks/setup-hooks.sh` (see [Git hooks](#git-hooks)).

### Public landing page

The standalone React site lives in `site/` and shares the app's White, Beige, and Dark palettes. It needs no API or database. With the local Traefik proxy and a trusted host configured, set `SITE_SUBDOMAIN` in `.env` (default `site.planner`) and open `https://site.planner.local`:

```bash
docker compose up -d --build site
docker compose exec site npm run lint
docker compose exec site npm run typecheck
docker compose exec site npm run coverage
docker compose exec site npm run build
docker compose exec site npm run test:e2e
```

The site listens on port 5174 inside Docker and has its own dependency volume. Without Docker, run `npm ci` then `npm run dev` from `site/`. Set `VITE_APP_URL` to change the registration destination; the default is `https://planner.thiagobraga.dev`. Playwright starts a preview of the built site automatically, or uses `PLAYWRIGHT_BASE_URL` when supplied.

Set `DOCKER_USER` before the first site build to match your host UID/GID. A fresh dependency volume inherits that owner; existing volumes keep their original ownership when this setting changes.

Build the standalone nginx image with `docker build -f .docker/site/Dockerfile --target production -t planner-site .`. Override its destination with `--build-arg VITE_APP_URL=https://your-planner.example.com`. The site image is prepared for independent hosting; the existing production deployment continues to deploy the app and API.

### Local PostgreSQL 18 upgrade

Docker Compose starts PostgreSQL 18 on a new `pgdata18` volume. Existing `pgdata` volumes stay available. For local data you want to keep, run the first two commands with the PostgreSQL 16 stack still running, then update the checkout:

```bash
install -d -m 700 backups
(umask 077 && docker compose exec -T postgres sh -ec 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > backups/dev-pg16.dump)
docker compose stop api
docker compose up -d --wait postgres
docker compose exec -T postgres sh -ec 'pg_restore --exit-on-error --single-transaction --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/dev-pg16.dump
docker compose up -d
```

For a fresh dev database, run `docker compose up -d` after updating. The API applies migrations on startup.

### Production deployment

Production uses `compose.prod.yml` for the shared PostgreSQL, Redis, and nginx router services. `compose.prod.color.yml` starts the app, API, and one-shot migration in separate blue and green Compose projects. The router stays on `127.0.0.1:8080` while the deploy script prepares the inactive color, checks it, switches nginx, and verifies both public app and API responses before stopping the old color.

GitHub Actions runs `infra/scripts/deploy/blue-green-deploy.sh <commit-sha>` after building and scanning the SHA-tagged images. For a manual deployment from the production checkout, set `CORS_ORIGIN=https://planner.thiagobraga.dev` and run the same script with a published 40-character commit SHA. Public verification uses `CORS_ORIGIN` unless `PUBLIC_URL` is set. The script serializes runs with `flock`. Runtime state is kept in `infra/state/.active-color`, `infra/state/.active-image`, `infra/state/.previous-image`, and `infra/config/router/00-upstreams.conf`; these files are ignored by Git and must be preserved between deploys.

To roll back after a completed switch, run the script with the previous image SHA:

```bash
export CORS_ORIGIN=https://planner.thiagobraga.dev
bash infra/scripts/deploy/blue-green-deploy.sh "$(cat infra/state/.previous-image)"
```

PostgreSQL, Redis and the router run patched images built from `.docker/`. Deploys do not update these containers; `infra/scripts/deploy/refresh-infra.sh` does. See [docs/deploy.md](docs/deploy.md).

The first rollout from the legacy single-app stack briefly releases port 8080 before the router can bind it, so a short 502 window is unavoidable on that bootstrap with the host nginx configuration unchanged. Later rollouts keep the router bound. Migrations must remain backward-compatible because the old API serves while the new color migrates and starts. A failed switch restores the old router target before the old color is stopped. Do not use `docker compose down -v` for deployment or rollback.

### Production PostgreSQL 18

The production upgrade is complete. Deployments use `compose.prod.yml` directly with PostgreSQL 18 and the existing external `<shared-project>_pgdata18` volume. The deploy script preserves the running container's Compose project name and rejects non-PG18 images before changing services.

The cluster's `.planner-upgrade-ready` guard remains required to prevent startup on an unprepared volume. The old `deploy/.postgres-18-ready` marker is no longer used. Do not rename or recreate the data volume. Retain the old PostgreSQL 16 volume and final cutover dump for at least 14 days after the upgrade; never switch back to that stale volume after new writes.

## Project Structure

```
📁 planner/
├── 📁 api/                       # Express + PostgreSQL + Redis backend
│   └── 📁 src/
│       ├── 📁 db/                # connection pool, Redis clients, SQL migrations (run at startup)
│       ├── 📁 engines/           # recurrence rules (daily, weekly, monthly, yearly)
│       ├── 📁 mcp/               # MCP server and tools for AI agents
│       ├── 📁 middleware/        # auth (session or token), CSRF, scopes, error handler
│       ├── 📁 oauth/             # OAuth 2.1 provider for hosted MCP clients
│       ├── 📁 parsers/           # Peggy grammars for the filter language and dates
│       ├── 📁 routes/            # HTTP controllers, one file per resource under /api/v1
│       ├── 📁 services/          # business logic and SQL; syncService broadcasts real-time events
│       ├── 📁 types/             # shared TypeScript types
│       └── 📁 utils/             # small helpers such as AppError
├── 📁 app/                       # React + Vite frontend (installable PWA)
│   ├── 📁 e2e/                   # Playwright end-to-end tests
│   ├── 📁 public/                # icons, splash screens, web manifest
│   └── 📁 src/
│       ├── 📁 api/               # fetch client and React Query setup
│       ├── 📁 components/        # UI pieces: board, daily, dnd, habits, monthly, settings, ui
│       ├── 📁 contexts/          # AuthContext: login state and socket lifecycle
│       ├── 📁 hooks/             # useSync (real-time), drag and drop, preferences, shortcuts
│       ├── 📁 i18n/              # translations
│       ├── 📁 pages/             # one component per route; admin/ holds admin screens
│       ├── 📁 stores/            # Zustand stores and optimistic update helpers
│       ├── 📁 types/             # shared TypeScript types
│       └── 📁 utils/             # socket singleton, date ranges, small helpers
├── 📁 site/                      # Standalone public landing page and Playwright tests
├── 📁 .docker/                   # Dockerfiles, entrypoints, nginx, Redis and pgAdmin config
├── 📁 .github/
│   ├── 📁 workflows/             # numbered CI, release and deploy pipelines
│   └── 📄 dependabot.yml         # weekly dependency updates
├── 📁 .claude/                   # Claude Code agents, commands and skills for this repo
├── 📁 .hooks/                    # versioned git hooks (pre-commit, pre-push)
├── 📄 CLAUDE.md                  # rules for AI agents; AGENTS.md, GEMINI.md and copilot-instructions.md symlink to it
├── 📄 DESIGN.md                  # design system: palette, typography, spacing
├── 📄 compose.yml                # dev stack: api, app, site, Postgres, Redis, pgAdmin
├── 📄 compose.prod.yml           # production stack, images from GHCR
├── 📄 release-config.json        # release-please settings
├── 📄 release-manifest.json      # last released version, kept by release-please
├── 📄 CHANGELOG.md               # generated by release-please
├── 📄 .env.example               # required environment variables
└── 📄 README.md
```

## MCP Server

Planner has an [MCP](https://modelcontextprotocol.io) server at `/api/v1/mcp` for Claude Code, Claude Desktop, Cursor, VS Code and other clients. It uses the same personal API tokens as the REST API.

### API token

- Create one in **Settings > Integrations**: _Read only_ or _Read & write_, plus an expiry. The token (`plnr_...`) is shown once.
- Send it as `Authorization: Bearer plnr_...`. No cookies or CSRF token needed.
- Read-only tokens get `403 INSUFFICIENT_SCOPE` on writes. Tokens cannot reach token management or admin routes.
- Changes made with a token sync live and are attributed to it. Settings > Integrations lists recent agent activity, and History shows it next to your own.
- Tokens stop working when you revoke them, reset your password, or an admin disables your account.

```bash
curl -H "Authorization: Bearer plnr_xxxxxxxx" https://planner.local/api/v1/daily/2026-10-05/2026-10-11
```

### Connect an agent

```bash
claude mcp add --transport http planner https://planner.local/api/v1/mcp \
  --header "Authorization: Bearer plnr_xxxxxxxx"
```

- Read tools (today, upcoming, inbox, collections, sections, statuses, labels, custom fields, search, filters, habits and habit history) are always on.
- A Read & write token manages tasks (including reorder, postpone and bulk updates), collections, sections, statuses, labels, custom fields, habits and habit groups.
- Full list and ready-to-paste setups: **Settings > Integrations** and `api/src/mcp/tools/`.
- Dates like "next friday 3pm" are resolved in your timezone.

Use `list_collections` before `create_collection`. The tool requires write scope and accepts a `name`, optional `parent` name or ID, optional hex `color`, and optional `view` (`list` or `kanban`). Omit `parent` to create a root collection. Pass parent IDs when names are ambiguous. Kanban sets your personal columns/cards view, grouped by status. Creation and the initial view commit together.

### Limits and deletions

- Each token or OAuth app gets 600 calls a minute; a `429 RATE_LIMITED` answer carries `Retry-After`. Request bodies are capped at 2 MB.
- Long listings stop at 100 tasks and name the `offset` for the next page.
- Deleting a collection, section, label, custom field, status, habit or habit group takes a `confirm` argument equal to its name. The refusal says what would be affected.
- Not available over MCP on purpose: tokens, OAuth grants, passwords, admin, collaborators and invitations, preferences and saved colors. Reminders and saved filters are not exposed yet, and an archived collection or habit can only be restored in the app.

### Find and move tasks by status

`get_collection` and `search` show the status next to each task. To list just the Ideas tasks, call `filter_tasks` with `#bulletplanner.org & status:Ideas`. Collection names can include dots and hyphens. Copy the `status:` field into a filter to match the full status name, ignoring case. Use quotes for names with spaces or operators, for example `status:"A fazer"`.

Copy a task's `id:` value, then call `update_task` with only `id` and `status`, for example `{"id":"<task-id>","status":"Backlog"}`. Use the status name as stored, including any leading `#` or `@`, or use its ID. This requires a read & write token. If the status is unknown, the error lists the valid names and IDs for the task's collection.

### Custom fields

`create_task` and `update_task` take `fields`, a map of field name to value: `{"id":"<task-id>","fields":{"PR":"649","Branch":"feat/x"}}`. A value may also be `{"value":"Login screen","url":"https://..."}`, and `null` clears the field on update. A field can have several values: a value or a list (`{"PR":["688","690"]}`) replaces them all, and `{"PR":{"add":"690"}}` adds to them. Fields you do not name stay as they are. `list_custom_fields` shows what exists; `create_custom_field` adds one with an optional `link_template` such as `https://github.com/org/repo/pull/{value}` and an optional `color` for its chips. Omit `collection` for a personal field.

### Agent workflow

Plans and progress live in Planner, not in private agent todo lists. One loop per task:

1. **Read the plan.** `get_task` on the parent card returns its document (with `revision`), subtasks, active claim and comments.
2. **Claim a Ready subtask.** `claim_task` succeeds for one caller only; anyone else gets `TASK_CLAIMED` with the holder and expiry. Claims expire (default 30 min) so a crashed agent never blocks the task; `force: true` recovers one on purpose.
3. **Set the status.** `update_task` with the collection's in-progress status (`list_statuses` names them).
4. **Report evidence.** `add_comment` with what changed, test results and the PR link. Comments show the token's name and links open from the task panel.
5. **Edit the plan, never overwrite it.** `save_task_document` takes the `revision` you read; a newer human edit makes it fail instead of being replaced. Re-read and retry.
6. **Release and hand off.** `release_task`, then move the subtask to the review status.

`create_tasks_batch` with an `idempotency_key` creates subtasks once, however often a retry repeats the call. `import_markdown` turns a spec folder into one parent card (with `due`, `section`, `status` or `completed`), with a dry-run preview and `undo_import`. More than 200 subtasks are split across numbered cards.

### Bulk import

`start_import_job` takes up to 100 specs, runs in the background and `get_import_job` reports each as created, deduplicated or failed. To keep file text out of the model, let the script read the folders:

```bash
PLANNER_URL=https://planner.local PLANNER_API_TOKEN=plnr_xxxxxxxx \
  node api/scripts/planner-import.mjs --collection Work --completed path/to/specs/*
```

It reads only `plan.md` and `task.md`, and running it again adds nothing.

### Hosted clients (claude.ai, ChatGPT)

- Add `https://<your-planner>/api/v1/mcp` as a custom connector, then approve on the Planner consent screen (read & write or read only).
- Manage or **Disconnect** the app under **Settings > Integrations > Connected apps**.
- Planner is its own OAuth 2.1 server (PKCE S256, dynamic client registration, rotating refresh tokens). The issuer is `PUBLIC_BASE_URL`, default `CORS_ORIGIN`, and it must be public HTTPS.

## CI workflows

Workflow files and names are numbered in the order work happens. Each job carries the workflow number plus a letter (`2b`, `4c`), so the Actions sidebar keeps the order.

`ci.yml` is the entry point for PRs, pushes and releases. It decides what runs and calls the numbered reusable workflows, so one run in the Actions list shows the whole chain. `7.infra-images.yml` runs on its own.

| Workflow             | Runs when                                                                        | Does                                                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`             | PR and push to `main`, Monday schedule, by hand                                  | 0a detects changed paths, then calls the workflows below                                                                                                    |
| `1.review.yml`       | PR                                                                               | 1a fails on high-severity dependency changes; 1b lints workflows with actionlint and zizmor, only when the PR touches `.github/`                            |
| `2a.quality.yml`     | After changed-path detection                                                     | App/API lint, typecheck, tests, build, E2E; site lint, typecheck, coverage, build and standalone E2E for site/shared theme changes or non-PR runs                      |
| `2b.security.yml`    | In parallel with 2a                                                              | `npm audit` for root/API/app/site, secret scan, SBOM, Dockerfile and Compose checks, infra image scans; CodeQL for source/workflow changes                  |
| `2c.container.yml`   | PR touching `api/`, `app/`, `site/`, `.docker/`, Compose or root `package*.json` | Builds the api, app and site images and scans them with Trivy                                                                                               |
| `3.release.yml`      | Push to `main`, after 2a and 2b passed                                           | 3a skips if `main` moved on; 3b release-please opens or updates the release PR, or on its merge creates the tag and a **draft** release                     |
| `4.deploy.yml`       | After 3 created a release, or by hand from `main`                                | 4a validates blue/green scripts; 4b builds SHA images; 4c scans them; 4d moves `latest` and `vX.Y.Z`; 4e deploys to the VPS; 4f publishes the draft release |
| `7.infra-images.yml` | Monday schedule, push to `main` that changes its files, by hand                  | 7a finds the nginx, PostgreSQL and Redis images; 7b builds, starts, scans and publishes them. `refresh-infra.sh` puts them in production                    |

- Every push to `main` gets a run, even a docs-only one, because 3a leaves the release to the newest push. A docs-only push skips 2a and 2b when the commit before it has a green run.
- Release is published last: the tag exists and the GitHub Release stays a draft until 4e deployed and the public health check passed. A failed deploy rolls back and leaves the draft unpublished.
- Deploy only follows a release merge and only runs from `main`. A manual run from another branch skips every job.
- Deploy runs in the `production` environment. Adding a required reviewer there makes it wait for approval.
- Actions are pinned to commit SHAs (Dependabot keeps them current), workflows default to no permissions, and every job has a timeout.
- PRs read the Docker cache but never write it. Only deploy writes it.

## Releases

Versions follow [SemVer](https://semver.org/) and tags are `vX.Y.Z`. [release-please](https://github.com/googleapis/release-please) reads Conventional Commits on `main` and keeps one release PR open.

| Commit                                          | Bump                            |
| ----------------------------------------------- | ------------------------------- |
| `fix:`                                          | patch                           |
| `feat:`                                         | minor                           |
| `feat!:` or `BREAKING CHANGE:` footer           | major (minor while below 1.0.0) |
| `docs`, `style`, `test`, `chore`, `ci`, `build` | none, hidden from the changelog |

To cut a release, merge the release PR. It bumps the version, updates `CHANGELOG.md`, tags `vX.Y.Z`, deploys and then publishes the GitHub Release (see [CI workflows](#ci-workflows)). Plain pushes to `main` do not deploy.

Publishing the release needs no extra secret: it uses the workflow's own `GITHUB_TOKEN`. PRs opened by `GITHUB_TOKEN` do not trigger CI, so the release PR shows no checks. That is harmless because the same checks run on `main` before anything is tagged. Optionally set the `RELEASE_PLEASE_TOKEN` secret (a PAT or app token with `contents` and `pull requests` write) to get checks on the release PR too.

A draft that was never published means its deploy failed. Fix forward and merge the next release PR, or publish it by hand with `gh release edit vX.Y.Z --draft=false`.

The release version is unrelated to `BUILD_ID` / `/api/v1/version`, which only detect a new deploy for the "update available" toast.

## Testing & Coverage

Two coverage reports are browsable on the coverage host: the Vitest report at `https://coverage.planner.local` and the Playwright E2E report at `https://coverage.planner.local/e2e/`. Both are served by a static nginx container from `app/coverage-reports/`, which sits outside `dist/` so app builds never wipe it.

Prerequisites:

- The `coverage.planner.local` entry in `/etc/hosts`. TLS is provided by Traefik and is pre-configured for this host. In isolated worktree stacks the host is `coverage.<letter>.planner.local`, for example `coverage.a.planner.local`.

```bash
docker compose up -d                                    # includes the coverage container
docker compose exec app npx vitest run --reporter=html  # Vitest report (coverage-reports/)
docker compose exec app npm run test:e2e:coverage       # E2E report (coverage-reports/e2e/)
```

`test:e2e:coverage` builds the app with istanbul instrumentation (`VITE_COVERAGE=true`), runs Playwright against a `vite preview` server on port 4173, collects a `window.__coverage__` snapshot after each test into `coverage-e2e/raw/`, and merges them into `coverage-reports/e2e/`. Coverage is opt-in: plain `npm run test:e2e` stays un-instrumented. Only frontend code is covered; API routes hit during E2E are not counted.

## Contributing

Contributions are welcome. Use [Conventional Commits](https://www.conventionalcommits.org/) for commits and branch names (`feat/`, `fix/`, `chore/`, `docs/`, ...), because release-please builds the changelog and version bumps from them.

### Git hooks

Optional but recommended: they run the same checks CI does, so a red pipeline shows up locally instead of on GitHub. Enable once per clone:

```bash
bash .hooks/setup-hooks.sh     # sets core.hooksPath to .hooks/
```

| Hook       | Runs                    |
| ---------- | ----------------------- |
| pre-commit | `lint`                  |
| pre-push   | `lint`, `test`, `build` |

Both only check the packages your change touches, so a docs-only commit does no work and an `api/` change never waits on the app suite. Commands run natively when `node_modules` is present, otherwise through the running compose service. With neither available they warn and skip instead of blocking you.

Bypass a single run with `--no-verify`, or `export SKIP_HOOKS=1` for a session. Disable entirely with `git config --unset core.hooksPath`.

### Workflow

1. Fork the repository.
2. Create a branch: `git checkout -b feat/my-feature`
3. Commit your changes: `git commit -m "feat: add my feature"`
4. Push the branch: `git push origin feat/my-feature`
5. Open a pull request.

## License

This project is licensed under the [MIT License](./LICENSE).
