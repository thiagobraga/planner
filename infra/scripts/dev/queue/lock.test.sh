#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PLANNER="$SCRIPT_DIR/../../../../planner"
tmp=$(mktemp -d)
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$tmp"' EXIT
export HOME="$tmp/home" XDG_STATE_HOME="$tmp/state" TRACE="$tmp/trace"
unset PLANNER_QUEUE_HELD
mkdir -p "$HOME/.local/bin"
ln -s "$PLANNER" "$HOME/.local/bin/planner"

fail() { echo "FAIL: $*" >&2; exit 1; }
queue_run() { bash "$PLANNER" queue run -- "$@"; }
wait_for() { for _ in $(seq 100); do [[ -e $1 ]] && return; sleep 0.05; done; fail "$1 never appeared"; }

# Commands take turns, whichever folder they start from.
# shellcheck disable=SC2016 # expanded by the inner shell
job='echo "start $1" >> "$TRACE"; sleep 0.3; echo "end $1" >> "$TRACE"'
for n in 1 2 3; do
  mkdir -p "$tmp/dir$n"
  (cd "$tmp/dir$n" && queue_run bash -c "$job" _ "$n") 2> /dev/null &
done
wait
[[ $(wc -l < "$TRACE") == 6 ]] || fail "Not every command ran"
while read -r _ started && read -r _ ended; do
  [[ $started == "$ended" ]] || fail "Commands overlapped: $(tr '\n' ' ' < "$TRACE")"
done < "$TRACE"

# The command keeps its folder, arguments, stdin and exit status.
[[ $(cd "$tmp/dir1" && queue_run pwd) == "$tmp/dir1" ]] || fail "Folder was not kept"
[[ $(queue_run printf '%s|' 'a b' --flag) == 'a b|--flag|' ]] || fail "Arguments were not kept"
[[ $(echo input | queue_run cat) == input ]] || fail "Stdin was not kept"
status=0
queue_run bash -c 'exit 7' || status=$?
[[ $status == 7 ]] || fail "Exit status was $status, expected 7"

# A nested call runs at once instead of waiting for its own parent.
[[ $(timeout 10 bash "$PLANNER" queue run -- bash "$PLANNER" queue run -- echo nested) == nested ]] || fail "Nested call did not run"

# Waiting names the command that holds the lock, and a killed holder frees it.
bash "$PLANNER" queue run -- bash -c "touch '$tmp/held'; exec sleep 60" &
holder=$!
wait_for "$tmp/held"
queue_run touch "$tmp/after" 2> "$tmp/err" &
waiter=$!
for _ in $(seq 100); do grep -q 'sleep 60' "$tmp/err" && break; sleep 0.05; done
grep -q 'sleep 60' "$tmp/err" || fail "Waiting did not name the holder: $(<"$tmp/err")"
[[ ! -e $tmp/after ]] || fail "Command ran while the lock was held"
kill -KILL "$holder"
wait_for "$tmp/after"
wait "$waiter" || fail "Waiting command failed"

# The list shows runs from every checkout, one line each, without needing Redis.
mkdir "$tmp/bin"
ln -s "$(type -P false)" "$tmp/bin/docker"
ln -s "$(type -P false)" "$tmp/bin/npm"
queue_list() { PATH="$tmp/bin:$PATH" bash "$PLANNER" queue list 2> /dev/null || true; }
git init -q "$tmp/alpha"
git init -q "$tmp/beta"
mkdir "$tmp/alpha/app"
[[ -z $(queue_list) ]] || fail "Idle list is not empty: $(queue_list)"
hold="touch '$tmp/listed'; until [[ -e '$tmp/release' ]]; do sleep 0.05; done"
(cd "$tmp/alpha/app" && exec bash "$PLANNER" queue run -- bash -c "$hold") &
holder=$!
wait_for "$tmp/listed"
(cd "$tmp/beta" && exec bash "$PLANNER" queue run -- echo 'two
lines') > /dev/null 2>&1 &
waiter=$!
expected="running    alpha: bash -c $hold
waiting    beta: echo two lines"
for _ in $(seq 100); do [[ $(queue_list) == "$expected" ]] && break; sleep 0.05; done
[[ $(queue_list) == "$expected" ]] || fail "Runs were listed as: $(queue_list)"
touch "$tmp/release"
wait "$holder" "$waiter"
[[ -z $(queue_list) ]] || fail "Finished runs are still listed: $(queue_list)"

if queue_run 2> /dev/null; then fail "A call without a command was accepted"; fi

echo 'queue lock: all passed'
