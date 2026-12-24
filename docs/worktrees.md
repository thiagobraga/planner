# Worktree lifecycle

Use for any non-trivial change (see Git in `CLAUDE.md`). Each worktree with a stack gets a letter, whichever agent works in it: `https://a.planner.local`, `https://b.planner.local` and so on, up to `h`.

## 1. Start

Set the first line and run the whole block from the main checkout. It ends with the app running from the new branch.

```bash
type=feat slug=my-feature
letter=$(planner check host) && n=$(($(printf %d "'$letter") - 97)) &&
git fetch origin && git worktree add --no-track -b "$type/$slug" ".worktrees/$slug" origin/main &&
cd ".worktrees/$slug" &&
grep -vE '^(COMPOSE_PROJECT_NAME|APP_SUBDOMAIN|SITE_SUBDOMAIN|CORS_ORIGIN|POSTGRES_PORT|REDIS_PORT)=' ../../.env > .env &&
cat >> .env <<EOF && planner up && planner health && echo "https://$letter.planner.local"
COMPOSE_PROJECT_NAME=planner-$slug
APP_SUBDOMAIN=$letter.planner
SITE_SUBDOMAIN=site.$letter.planner
CORS_ORIGIN=https://$letter.planner.local
POSTGRES_PORT=$((6532 + 100 * n))
REDIS_PORT=$((6579 + 100 * n))
EOF
```

Then push an empty commit, open the draft PR and write code.

- Always create worktrees inside the project's `.worktrees/` (gitignored), never in sibling `../planner-*` folders.
- Never symlink or share `node_modules` between worktrees. Verify with the worktree's own stack or `npm ci` inside it.
- A push where `.hooks/pre-push` reports "skipped" checks was not verified: fix the environment, then push.

## 2. How the letter is chosen

`planner check host` prints the first letter that is off. It only looks at the letter's PostgreSQL port, so it takes milliseconds.

If all eight are on, it frees the first stale stack and prints that letter. A stack is stale when its folder is gone, its PR is merged or closed, or no file, commit or container is newer than 24 hours. Freeing it removes the worktree, containers and volumes and keeps the branch. If the worktree has uncommitted work or a process runs in it, the stack is only stopped.

If none is stale, it lists the stacks in use and fails. Ask the user which one to stop. Do not add a ninth letter.

A stopped stack does not keep its letter. Before you start it again, run `planner check host <letter>`. If the letter is on, take another one and change the variables above in its `.env`.

## 3. When something fails

- **`port is already allocated`:** another agent took the letter first. Run `planner check host` again and update `.env`.
- **`ERR_CERT_AUTHORITY_INVALID`:** the certificate lacks the host. Check that `/p/linux/scripts/mkcert.conf` has every name of the letter written out (mkcert fails with `*`), run `bash /p/linux/scripts/mkcert-local`, then `docker restart traefik`.
- **The host does not resolve:** its line is missing in `/etc/hosts`.

## 4. Develop

Keep the app open in a browser at `https://<letter>.planner.local`. `planner` commands act on the worktree you are in.

## 5. Finish

Mark the PR ready as "Finish the PR" in `CLAUDE.md` says. Keep the stack running during review.

After you merge the PR (see "PR accepted" in `CLAUDE.md`), clean up only this task's leftovers, once the branch is merged and the worktree has no uncommitted work: `docker compose down -v` inside the worktree, then from the main checkout `git worktree remove .worktrees/<slug>` and `git branch -d <branch>`. Never remove the main stack's volumes: they hold the dev database. If the task used no worktree, run `docker compose down` for the stack you started and keep its volumes.

For a broader cleanup ("remove leftovers", "tear down worktrees"), check which branches are merged to `main`, list the worktrees that are safe to remove and ask before running `docker compose down -v` and `git worktree remove`.
