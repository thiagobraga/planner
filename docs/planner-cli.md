# `planner` CLI

`./planner` at the repo root starts and stops the local stacks and manages the verification user. The first run links it into `~/.local/bin` (or `~/bin`), so `planner` works from anywhere. An existing link is never moved.

Requires Bash, Docker Compose, `curl`, `jq`, `git`, and Chrome for `browser`.

## Which checkout it drives

The repository that holds the current directory, not the one the PATH link points to. In a worktree, `planner up` uses that worktree's `compose.yml` and `.env` (its own compose project, subdomain and ports; see [worktrees.md](worktrees.md)). Outside a Planner checkout it falls back to the repository the script lives in. Inside a worktree that has no `planner` file yet, run the main checkout's copy: it still resolves the worktree.

## Stack commands

```sh
planner [command] [target] [options]
```

| Command | What it does |
| ------- | ------------ |
| (none), `-v` | Print the version from `package.json` |
| `up` | `docker compose up -d` |
| `down`, `stop` | `docker compose down --timeout=0`. Never removes volumes |
| `build` | `docker compose build` |
| `health` | Wait until the containers are running and healthy; fails after `PLANNER_HEALTH_TIMEOUT` seconds (default 300) |
| `browser` | Open the target in Chrome, in the background |
| `logs` | Follow the logs |
| `run`, `start` | `down`, `build`, `up`, `health`, `browser`, `logs` in order |
| `-q` | Print only status lines; docker output shows only if a step fails. With `run`, skips the browser and the logs |

Every command above also has a flag form (`--up`, `-u`, ...); `planner -h` lists them. One command and one target per call.

Targets: `app` (default: api, app, postgres, redis), `debug` (the compose `debug` profile: pgAdmin, coverage report), `site` (the marketing site, `site` profile).

`browser` opens `https://<APP_SUBDOMAIN>.local`, `https://<SITE_SUBDOMAIN>.local`, or the pgAdmin and coverage hosts. Override with `APP_URL`, `SITE_URL`, `DEBUG_URLS`, `CHROME_PROFILE`, `CHROME_APP_ID`. The installed Planner app window is used only for the main stack.

The VS Code tasks in `.vscode/tasks.json` call these commands. The first one runs `./planner` to create the link; the others call `planner`.

## Queue

Agents in several worktrees share one machine, so heavy commands (`test`, `test:e2e`, `build`, `coverage`, and pushes, whose hook runs them) take turns: one at a time, across all checkouts. Nothing here starts on its own.

```sh
planner queue run -- docker compose exec -T api npm run test   # wait for the turn, then run here
planner queue run -- git push                                  # also covers the pre-push checks
```

`run` keeps the folder, output and exit status of the command, and needs no service: it is a file lock (`flock`) that the kernel frees when the command ends or is killed. While it waits it prints which command holds the turn. The pre-push hook takes the same lock, but only after `git push` has opened its connection; `queue run -- git push` waits first.

`planner queue list` starts with these runs, from every worktree and including the pre-push hook: `running` or `waiting`, the worktree and the command. It reads them from the open lock file (`/proc`, Linux only), so they show even when Redis does not start. The BullMQ jobs come after them; a job in progress shows in both parts.

To do something else while a command waits, or to choose the order, queue it with BullMQ:

```sh
planner queue test                  # queue the api and app tests of this checkout, returns at once
planner queue test app e2e          # or choose: api, app, site, e2e
id=$(planner queue add -- COMMAND)  # any other command
planner queue add -p 1 -- COMMAND   # ahead of the default priority, 10
planner queue list                  # runs of all worktrees, then active, waiting and finished jobs
planner queue wait "$id"            # wait, print the output, return the exit status
planner queue logs "$id"            # output so far
planner queue down                  # stop the queue's Redis; history is kept
```

The first of these starts a Redis container (`planner-queue`) and installs BullMQ in `infra/scripts/dev/queue/`. `add` starts a worker, which exits when the queue is empty. Queued jobs take the same lock as `run`. A job whose worker died is marked failed and not repeated. State and output live in `~/.local/state/planner/queue/`.

Stopping `docker compose exec` from outside (Ctrl+C, a timeout) frees the turn, but the process inside the container can keep running.

## Check a host

```sh
planner check host           # first letter that is off; frees a stale stack if all are on
planner check host <letter>  # only says on or off
```

Progress goes to stderr and the letter to stdout, so `letter=$(planner check host)` works. The rules are in [worktrees.md](worktrees.md).

## Verify

A throwaway user to check the app with, one per checkout.

```sh
planner verify register                 # create and log in; prints email and password
planner verify doctor                   # is this stack worth driving?
planner verify api METHOD PATH [JSON]   # call the API as that user
planner verify sql "SELECT ..."         # read-only
planner verify cleanup                  # delete that user
```

The user gets the host's timezone (override with `PLANNER_TZ`). Its login is kept in `~/.local/state/planner/<project>/`. Screenshots go to `app/dist/screenshots/<yyyy-mm-dd>-<slug>/` and are attached to the PR. The `verify-planner` skill (`.claude/skills/verify-planner/`) drives the browser with it.

To run several copies of Planner at once, use one worktree each (see [worktrees.md](worktrees.md)): each has its own branch, `node_modules`, containers and ports.

## Files

- `planner`: stack commands, argument parsing.
- `infra/scripts/dev/planner-verify.sh`: `planner verify`, sourced by `planner`.
- `infra/scripts/dev/planner-queue.sh`: `planner queue`, sourced by `planner`.
- `infra/scripts/dev/queue/`: the lock (`lock.sh`), the BullMQ client and worker (`queue.mjs`), its Redis (`compose.yml`) and their tests.
- `infra/scripts/dev/planner-check.sh`: `planner check`, sourced by `planner`.
- `infra/scripts/dev/planner.test.sh`, `infra/scripts/dev/planner-check.test.sh`: tests with stubbed commands; run by CI.
