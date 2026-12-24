#!/usr/bin/env bash
# One heavy command at a time on this machine, across all worktrees.
#   lock.sh <command> [args...]   wait for the turn, then become that command
#   source lock.sh                for take_queue_turn; the shell holds the lock until it exits

queue_state_dir() {
  echo "${XDG_STATE_HOME:-$HOME/.local/state}/planner/queue"
}

# take_queue_turn <label>: children inherit fd 9, so the lock lasts as long as any of
# them runs, and the kernel frees it even after a SIGKILL.
take_queue_turn() {
  [[ -z ${PLANNER_QUEUE_HELD:-} ]] || return 0
  local lock
  lock="$(queue_state_dir)/lock"
  mkdir -p "${lock%/*}"
  exec 9>>"$lock"
  if ! flock -n 9; then
    echo "[queue] waiting for: $(<"$lock")" >&2
    flock 9
  fi
  printf '%s (pid %s, %s)\n' "$1" "$$" "$PWD" > "$lock"
  export PLANNER_QUEUE_HELD=1
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  set -euo pipefail
  if [[ $# -eq 0 ]]; then
    echo "Usage: $0 <command> [args...]" >&2
    exit 2
  fi
  take_queue_turn "$*"
  exec "$@"
fi
