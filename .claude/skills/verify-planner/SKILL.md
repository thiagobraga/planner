---
name: verify-planner
description: Drive the running Planner (BulletPlanner) web app in a real browser to prove a change works - launch or check the docker stack, register a throwaway user, exercise Daily, Collections, Habits or Settings > Integrations the way a user would, capture screenshots plus database proof, and delete the user afterwards. Use after a UI or API change in app/ or api/, or when asked to "verify", "see it working" or "screenshot" Planner.
---

# Verify Planner

Surface: React SPA at `https://<APP_SUBDOMAIN>.local` (default `https://planner.local`) over an Express API at `/api/v1`, PostgreSQL, Redis, behind Traefik with mkcert certs. The browser is the primary surface. The REST API and MCP endpoint (`/api/v1/mcp`) are secondary and are driven with curl through the helper.

Read `features/README.md` before driving. Each feature file there is a recipe.

Helper: the root `planner` CLI (`./planner` in a checkout, or `planner` once linked into `~/.local/bin`). Run it from inside the checkout you are verifying: it drives the stack of the repository that holds the current directory. Stack: `planner up|down|build|health|browser|logs [app|debug|site]`. Test user: `planner verify register|doctor|api|sql|cleanup` (one per checkout). See `docs/planner-cli.md`.

## Launch

Verify the checkout that holds the change. The dev containers bind-mount `./api` and `./app`, so the stack must be the one started from that checkout:

- Main checkout: stack `planner`, `https://planner.local`.
- Worktree (`.worktrees/<slug>`): its own `.env` sets `COMPOSE_PROJECT_NAME`, `APP_SUBDOMAIN`, ports. Follow `docs/worktrees.md` once per new subdomain (mkcert, `/etc/hosts`).

```bash
planner up && planner health
```

Ready means `planner health` printed `Healthy` (api and app running and healthy). Their start script installs deps and runs migrations, so an empty database reaches a usable state with no extra step. Do not run `npm run build` inside `app` after you start capturing: it clears `app/dist`, where the evidence lives.

Teardown: leave the stack running (it is the dev stack). Only `planner down` a stack this run started. The CLI never removes volumes: the main stack's volume holds the dev database.

## Doctor

```bash
planner verify doctor
```

Read-only. Passes only when: api and app containers are healthy, both bind-mount this checkout, the host resolves in `/etc/hosts`, `/api/v1/health` and `/` answer 200 through Traefik, Postgres answers, and (once registered) the test user's session is valid. Run it first, and again whenever a page looks wrong. If the bind-mount check fails, another checkout owns the stack: stop, do not drive it.

## Drive

1. Register the throwaway user (API, rate limits are off in dev):
   ```bash
   planner verify register   # prints email, password, base URL
   ```
   One test user per checkout: if one is left over, run `planner verify cleanup` first.
   The user's timezone is the host's, so the browser and the API agree on what "today" is. Override with `PLANNER_TZ=<IANA zone>`.
2. Browser: Playwright MCP tools (`mcp__playwright__browser_*`; load with ToolSearch). The mkcert certificate is already trusted.
   - Navigate to `<base>/login`, then force English before any other step, because the UI follows the browser language (pt-BR here):
     `browser_evaluate`: `() => { localStorage.setItem('planner_locale','en'); location.reload(); }`
   - Take a snapshot, fill the `Email` and `Password` textboxes, click `Sign in`. Landing on `/daily/list` proves login.
3. Use ARIA roles and names from `browser_snapshot`, never coordinates. Handles that exist already: `navigation "Main navigation"` links `Daily`, `Inbox`, `Habits`, `Collections`; `button "Search"`, `button "Planner menu"`; `q` opens `dialog "Quick add task"`.
4. Set up preconditions through the API, not the UI: `planner verify api POST /collections '{"name":"verify-board","color":"#adb9c1"}'`. Drive the feature itself through the UI.
5. Side effects: `planner verify sql "SELECT ..."` (read-only), filtered by `users.email` of the test user.

Existing Playwright specs (`app/e2e/*.spec.ts`, `docker compose exec app npm run test:e2e`) are the regression suite. They are not proof for a new change unless you add a spec for it. They register their own user and some leave data, so do not use them as the drive path here.

## Evidence

Proof of a feature is all of:

- Screenshot after the action at desktop width and at 390px wide (`browser_resize` 390x844), saved with `browser_take_screenshot` `filename` to the absolute path `<checkout>/app/dist/screenshots/<yyyy-mm-dd>-<slug>/<feature-id>-<state>-<width>.png`. One folder per change: the slug names it (`2026-12-23-planner-cli`). Every evidence file of the run goes there.
- The snapshot lines that show the action and the resulting state (the new list item, the `Reopen:` button after completing).
- A database row from `planner verify sql` that matches what the page shows (title, due date, completion flag).
- `browser_console_messages` at level `error`. `401` on `/api/v1/auth/me` before login is expected. Any other error fails the run.

Standards: exercise the real user path (UI inputs, shortcuts), not internal setters. Create preconditions by API only when the feature under test is not creation. Show the page before and after the action. Report a feature that cannot run as a failure with the unmet precondition, never as verified through another path.

Show screenshots to the user as clickable markdown links to the files.

## Attach to the PR

Every evidence file (screenshot, GIF, video) MUST be uploaded to the PR with `gh --attach`, in the same step that creates the PR or comments on it. A local path in the PR text is not evidence.

```bash
# new PR (always draft)
gh pr create --draft --title "<title>" --body-file <dir>/pr.md --attach '<dir>/a-1280.png#Alt text'
# existing PR
gh pr comment <n> --body-file <dir>/evidence.md --attach '<dir>/a-1280.png#Alt text'
```

- Reference each file in the body as `![alt](./a-1280.png)`; paths are relative to the body file.
- Needs `gh` 2.99.0 or later, up to 50 files per command. Images and GIFs over 10 MB: attach an MP4.
- A partial upload still creates the PR but exits non-zero: check the exit code and that each file renders.
- On someone else's PR, ask first. Never commit evidence to the repo.

## Cleanup

```bash
planner verify cleanup
```

Calls `DELETE /account` for the test user (cascades its tasks, collections, habits, tokens), confirms the row is gone and forgets the login. Screenshots stay until `app/dist` is rebuilt or the worktree is removed; they are disposable once attached to the PR. Then `browser_close`.

Never delete by pattern (`verify-%`) and never touch rows of other users: the dev database is shared with the person's own data.

## Parallel work

Use one worktree per agent: each has its own branch, `node_modules`, containers and ports. The Playwright MCP browser is shared per MCP server, so do not drive it from two agents at once. Never drive a stack that `doctor` rejects, and never log into a real account.
