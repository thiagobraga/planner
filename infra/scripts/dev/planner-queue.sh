#!/bin/bash

# planner queue - heavy commands from all worktrees take turns.
# Sourced by ./planner, never run directly. Docs: docs/planner-cli.md.
# `run` needs only flock, and `list` shows the runs before it needs Redis. The other
# subcommands use BullMQ and start its Redis and worker when they need them.

QUEUE_DIR="$(dirname "$SELF")/infra/scripts/dev/queue"
QUEUE_COMPOSE=(docker compose -p "${PLANNER_QUEUE_PROJECT:-planner-queue}" -f "$QUEUE_DIR/compose.yml")

# shellcheck source=infra/scripts/dev/queue/lock.sh
. "$QUEUE_DIR/lock.sh"

# usage_queue: print the queue help text.
usage_queue() {
  cat <<USAGE
Usage: planner queue <subcommand>

  run -- COMMAND            Wait for the turn, then run COMMAND here
  add [-p N] -- COMMAND     Queue COMMAND and print its job id (1 runs first, default 10)
  test [-p N] [SUITE...]    Queue the tests of this checkout and print a job id per suite:
                            api, app, site, e2e (default: api app)
  list                      Commands running or waiting in all worktrees, then the jobs:
                            active, waiting, finished
  wait ID                   Wait for a job, print its output, return its exit status
  logs ID                   Print the output of a job so far
  down                      Stop the queue's Redis (history is kept)
USAGE
}

# queue_node <args...>: run queue.mjs.
queue_node() {
  node "$QUEUE_DIR/queue.mjs" "$@"
}

# queue_up: install BullMQ after a lockfile change and start Redis.
queue_up() {
  mkdir -p "$QUEUE_STATE_DIR/redis"
  chmod 700 "$QUEUE_STATE_DIR"
  (
    flock 8
    [ "$QUEUE_DIR/node_modules/.package-lock.json" -nt "$QUEUE_DIR/package-lock.json" ] ||
      npm ci --prefix "$QUEUE_DIR" --ignore-scripts --no-audit --no-fund --silent
    "${QUEUE_COMPOSE[@]}" --progress quiet up -d --wait
  ) 8>"$QUEUE_STATE_DIR/setup.lock" >&2
}

# queue_worker: start a worker in the background. It waits for the current one, if any,
# and exits when the queue is empty, so a job added while a worker shuts down still runs.
# It must not inherit the caller's turn (fd 9, PLANNER_QUEUE_HELD).
queue_worker() {
  env -u PLANNER_QUEUE_HELD setsid flock -o "$QUEUE_STATE_DIR/worker.lock" \
    node "$QUEUE_DIR/queue.mjs" work </dev/null >>"$QUEUE_STATE_DIR/worker.log" 2>&1 9>&- &
}

# queue_job_id <id>: reject anything but a job number.
queue_job_id() {
  [[ ${1:-} =~ ^[0-9]+$ ]] || die "expected a job id"
}

# queue_test <priority> <suite...>: queue the tests of this checkout, one job per suite.
queue_test() {
  local priority=$1 suite id
  shift
  [ $# -gt 0 ] || set -- api app
  for suite in "$@"; do
    [[ $suite =~ ^(api|app|site|e2e)$ ]] || die "unknown suite '$suite', use api, app, site or e2e"
  done
  cd "$ROOT"
  queue_up
  for suite in "$@"; do
    case "$suite" in
      e2e) id="$(queue_node add "$priority" docker compose exec -T app npm run test:e2e)" ;;
      *) id="$(queue_node add "$priority" docker compose exec -T "$suite" npm run test)" ;;
    esac
    log "$suite tests queued as job $id: planner queue wait $id" >&2
    echo "$id"
  done
  queue_worker
}

# queue_logs <id>: print the output file of a job.
queue_logs() {
  local file="$QUEUE_STATE_DIR/logs/$1.log"
  [ -f "$file" ] || die "job $1 has no output yet"
  cat "$file"
}

# queue_down: stop Redis, unless jobs still need it.
queue_down() {
  if [ -n "$("${QUEUE_COMPOSE[@]}" ps -q)" ]; then
    [ "$(queue_node pending)" = 0 ] || die "jobs are still pending: planner queue list"
    "${QUEUE_COMPOSE[@]}" --progress quiet down
  fi
}

# cmd_queue <args...>: run the queue subcommand from the caller's directory.
cmd_queue() {
  local subcommand=${1:-} priority=10 status=0
  [ $# -eq 0 ] || shift
  QUEUE_STATE_DIR="$(queue_state_dir)"
  QUEUE_USER="$(id -u):$(id -g)"
  export QUEUE_STATE_DIR QUEUE_USER

  if [[ $subcommand =~ ^(add|test)$ ]] && [ "${1:-}" = -p ]; then
    priority=${2:-}
    [[ $priority =~ ^[1-9][0-9]{0,3}$ ]] || die "priority goes from 1 (first) to 9999"
    shift 2
  fi
  case "$subcommand" in
    run|add)
      [ "${1:-}" != -- ] || shift
      [ $# -gt 0 ] || { usage_queue >&2; die "$subcommand needs a command"; }
      ;;
    wait|logs) queue_job_id "$@" ;;
  esac

  case "$subcommand" in
    run) exec bash "$QUEUE_DIR/lock.sh" "$@" ;;
    add) queue_up; queue_node add "$priority" "$@"; queue_worker ;;
    test) queue_test "$priority" "$@" ;;
    list) list_queue_runs; queue_up; queue_node list ;;
    wait)
      queue_up
      queue_worker
      queue_node wait "$1" || status=$?
      [ ! -f "$QUEUE_STATE_DIR/logs/$1.log" ] || queue_logs "$1"
      return "$status"
      ;;
    logs) queue_logs "$1" ;;
    down) queue_down ;;
    *) usage_queue >&2; die "unknown queue subcommand '$subcommand'" ;;
  esac
}
