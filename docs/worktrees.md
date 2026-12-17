# Worktree lifecycle

Use for any non-trivial change (see Git in `CLAUDE.md`). `<name>` is a short unique name for the stack, normally your agent name in lowercase (`claude`, `codex`).

## 1. Create

```bash
git worktree add .worktrees/<slug> -b <type>/<slug>
```

Always inside the project's `.worktrees/` (gitignored). Never create sibling `../planner-*` folders.

## 2. Trust the new host

A new subdomain needs a trusted certificate before the browser can open it over HTTPS (`ERR_CERT_AUTHORITY_INVALID` otherwise). Once per new subdomain: add it to `/p/linux/scripts/mkcert.conf` (or confirm a wildcard covers it), run `bash /p/linux/scripts/mkcert-local` to regenerate `/p/projects/proxy/certs/localhost.pem`, `docker restart traefik`, then add the `/etc/hosts` entries.

## 3. Set up

In the worktree root, copy `.env.example` to `.env` and set:

```bash
COMPOSE_PROJECT_NAME=planner-<name>
APP_SUBDOMAIN=<name>.planner
SITE_SUBDOMAIN=site.<name>.planner
POSTGRES_PORT=<free port>   # default 6432 is taken by the main stack
REDIS_PORT=<free port>      # default 6479 is taken by the main stack
```

Then:

```bash
bash .hooks/setup-hooks.sh
docker compose up -d
```

Never symlink or share `node_modules` between worktrees. Verify with the worktree's own stack or `npm ci` inside it. A push where `.hooks/pre-push` reports "skipped" checks was not verified: fix the environment, then push.

## 4. Develop

Keep the app open in a browser at `https://<name>.planner.local`.

## 5. Finish

Mark the PR ready once implementation and verification are done. Keep the stack running during review.

After you merge the PR (when the user asks), clean up only this task's leftovers, once the branch is merged and the worktree has no uncommitted work: `docker compose down -v` inside the worktree, then from the main checkout `git worktree remove .worktrees/<slug>` and `git branch -d <branch>`. Never remove the main stack's volumes: they hold the dev database. If the task used no worktree, run `docker compose down` for the stack you started and keep its volumes.

For a broader cleanup ("remove leftovers", "tear down worktrees"), check which branches are merged to `main`, list the worktrees that are safe to remove and ask before running `docker compose down -v` and `git worktree remove`.
