# Worktree lifecycle

Use for any non-trivial change (see Git in `CLAUDE.md`). Each worktree with a stack gets a letter, whichever agent works in it: `https://a.planner.local`, `https://b.planner.local` and so on.

Use the first letter that is off. If `a`, `b` and `c` are running and `d` is not, use `d`:

```bash
for l in {a..h}; do docker ps --format '{{.Labels}}' | grep -qF "(\`$l.planner.local\`)" || { echo "$l"; break; }; done
```

A stopped stack does not keep its letter. If another one took it, pick again before starting it.

The letter also sets the ports, so two stacks never collide: `a` is 6532 and 6579, `b` is 6632 and 6679, and each next letter adds 100.

## 1. Create

```bash
git worktree add .worktrees/<slug> -b <type>/<slug>
```

Always inside the project's `.worktrees/` (gitignored). Never create sibling `../planner-*` folders.

## 2. Trust the new host

Letters `a` to `h` are ready: skip this step. Another letter needs a trusted certificate before the browser can open it over HTTPS (`ERR_CERT_AUTHORITY_INVALID` otherwise). Once per new letter: add `<letter>.planner.local` and its `api.`, `site.`, `db.` and `coverage.` names to `/p/linux/scripts/mkcert.conf` (write every name out: mkcert fails with `*`), run `bash /p/linux/scripts/mkcert-local` to regenerate `/p/projects/proxy/certs/localhost.pem`, `docker restart traefik`, then add the `/etc/hosts` entries.

## 3. Set up

In the worktree root, copy `.env.example` to `.env` and set:

```bash
COMPOSE_PROJECT_NAME=planner-<slug>
APP_SUBDOMAIN=<letter>.planner
SITE_SUBDOMAIN=site.<letter>.planner
CORS_ORIGIN=https://<letter>.planner.local
POSTGRES_PORT=6532   # letter a; b is 6632
REDIS_PORT=6579      # letter a; b is 6679
```

Then:

```bash
bash .hooks/setup-hooks.sh
docker compose up -d
```

Never symlink or share `node_modules` between worktrees. Verify with the worktree's own stack or `npm ci` inside it. A push where `.hooks/pre-push` reports "skipped" checks was not verified: fix the environment, then push.

## 4. Develop

Keep the app open in a browser at `https://<letter>.planner.local`.

## 5. Finish

Mark the PR ready once implementation and verification are done. Keep the stack running during review.

After you merge the PR (when the user asks), clean up only this task's leftovers, once the branch is merged and the worktree has no uncommitted work: `docker compose down -v` inside the worktree, then from the main checkout `git worktree remove .worktrees/<slug>` and `git branch -d <branch>`. Never remove the main stack's volumes: they hold the dev database. If the task used no worktree, run `docker compose down` for the stack you started and keep its volumes.

For a broader cleanup ("remove leftovers", "tear down worktrees"), check which branches are merged to `main`, list the worktrees that are safe to remove and ask before running `docker compose down -v` and `git worktree remove`.
