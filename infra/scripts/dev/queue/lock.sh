#!/usr/bin/env bash
# One heavy command at a time on this machine, across all worktrees.
#   lock.sh <command> [args...]   wait for the turn, then become that command
#   source lock.sh                for take_queue_turn; the shell holds the lock until it exits
#                                 and list_queue_runs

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

# list_queue_runs: print "state worktree: command" for each run, the running one first.
# Runs keep no record of their own: they are the processes with the lock file on fd 9.
# Children inherit it, so a run is a holder whose parent is not one, and it is waiting
# while its child is `flock 9`.
list_queue_runs() {
  local lock proc pid state command worktree args
  local -A parents=() commands=() waiting=()
  lock="$(queue_state_dir)/lock"
  for proc in /proc/[0-9]*; do
    [[ $proc/fd/9 -ef $lock ]] || continue
    pid=${proc#/proc/}
    # A process can end at any point of the scan.
    { mapfile -d '' -t args < "$proc/cmdline"; } 2>/dev/null || continue
    parents[$pid]=$(awk '/^PPid:/ { print $2 }' "$proc/status" 2>/dev/null) || continue
    if [[ ${args[*]} == 'flock 9' ]]; then
      waiting[${parents[$pid]}]=1
      continue
    fi
    [[ ${args[1]:-} != */lock.sh ]] || args=("${args[@]:2}")
    commands[$pid]=${args[*]}
  done
  for pid in "${!commands[@]}"; do
    [[ -z ${parents[${parents[$pid]}]:-} ]] || continue
    state=running
    [[ -z ${waiting[$pid]:-} ]] || state=waiting
    command=${commands[$pid]//[[:cntrl:]]/ }
    worktree=$(git -C "/proc/$pid/cwd" rev-parse --show-toplevel 2>/dev/null ||
      readlink "/proc/$pid/cwd") || continue
    printf '%-10s %s: %s\n' "$state" "${worktree##*/}" "${command:0:200}"
  done | sort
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
