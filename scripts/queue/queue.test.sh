#!/usr/bin/env bash
# Runs the BullMQ queue against its own Redis container and state folder.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PLANNER="$SCRIPT_DIR/../../planner"
tmp=$(mktemp -d)
export HOME="$tmp/home" XDG_STATE_HOME="$tmp/state" TRACE="$tmp/trace"
export PLANNER_QUEUE_PROJECT="planner-queue-test-$$"
unset PLANNER_QUEUE_HELD
mkdir -p "$HOME/.local/bin" "$tmp/work"
ln -s "$PLANNER" "$HOME/.local/bin/planner"
trap 'docker rm -f "$PLANNER_QUEUE_PROJECT-redis-1" > /dev/null 2>&1 || true; rm -rf "$tmp"' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
queue() { (cd "$tmp/work" && timeout 120 bash "$PLANNER" queue "$@"); }
workers() { pgrep -fc "$tmp/state/planner/queue/worker.lock" || true; }
wait_for() { for _ in $(seq 200); do [[ -e $1 ]] && return; sleep 0.05; done; fail "$1 never appeared"; }

# Queued commands run in order of priority, one at a time, and share the lock with `run`.
queue run -- bash -c "touch '$tmp/held'; until [[ -e '$tmp/release' ]]; do sleep 0.05; done; echo run >> '$TRACE'" &
wait_for "$tmp/held"
first=$(queue add -- bash -c "sleep 0.3; echo first >> '$TRACE'")
wait_for "$tmp/state/planner/queue/logs/$first.log"
low=$(queue add -- bash -c "echo low >> '$TRACE'")
high=$(queue add -p 1 -- bash -c "echo high >> '$TRACE'")
[[ ! -e $TRACE ]] || fail "A queued command ran while the lock was held"
queue list > "$tmp/list"
grep -Eq "^$first +active" "$tmp/list" || fail "List lacks the active job: $(<"$tmp/list")"
grep -Eq "^$low +waiting" "$tmp/list" || fail "List lacks the waiting job: $(<"$tmp/list")"
if queue down 2> "$tmp/err"; then fail "Redis stopped with jobs pending"; fi
touch "$tmp/release"
queue wait "$low" > /dev/null
[[ $(tr '\n' ' ' < "$TRACE") == 'run first high low ' ]] || fail "Wrong order: $(tr '\n' ' ' < "$TRACE")"
grep -Eq "^$high +completed" <(queue list) || fail "Finished job is not listed"

# A job keeps its folder and arguments; wait prints its output and returns its status.
id=$(queue add -- bash -c 'pwd; printf "%s|" "$@"; exit 7' _ 'a b' --flag)
status=0
queue wait "$id" > "$tmp/out" || status=$?
[[ $status == 7 ]] || fail "wait returned $status, expected 7"
grep -Fxq "$tmp/work" "$tmp/out" || fail "Folder was not kept: $(<"$tmp/out")"
grep -Fq 'a b|--flag|' "$tmp/out" || fail "Arguments were not kept: $(<"$tmp/out")"
[[ $(queue logs "$id") == "$(<"$tmp/out")" ]] || fail "logs and wait disagree"
grep -Eq "^$id +failed" <(queue list) || fail "Failed job is not listed as failed"

# A folder that is gone fails its job and not the worker.
mkdir "$tmp/gone"
queue run -- bash -c "touch '$tmp/held2'; until [[ -e '$tmp/release2' ]]; do sleep 0.05; done" &
wait_for "$tmp/held2"
blocker=$(queue add -- true)
wait_for "$tmp/state/planner/queue/logs/$blocker.log"
orphan=$(cd "$tmp/gone" && bash "$PLANNER" queue add -- true)
rmdir "$tmp/gone"
touch "$tmp/release2"
if queue wait "$orphan" > /dev/null 2>&1; then fail "A job without its folder passed"; fi

# Nothing stays behind: the worker exits when the queue is empty, and down stops Redis.
for _ in $(seq 200); do [[ $(workers) == 0 ]] && break; sleep 0.1; done
[[ $(workers) == 0 ]] || fail "The worker kept running on an empty queue"
queue down
[[ -z $(docker ps -aq --filter "name=$PLANNER_QUEUE_PROJECT") ]] || fail "Redis kept running"

# History and ids survive a restart.
next=$(queue add -- true)
(( next > orphan )) || fail "Job ids restarted at $next"
queue wait "$next"

for bad in 'add' 'add -p 0 -- true' 'add -p x -- true' 'wait 999999' 'wait ../x' 'logs ../../x'; do
  # shellcheck disable=SC2086 # split on purpose
  if queue $bad > /dev/null 2>&1; then fail "'queue $bad' was accepted"; fi
done

echo 'queue: all passed'
