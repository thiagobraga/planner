#!/bin/bash

# planner check - find a free host letter for a worktree stack.
# Sourced by ./planner, never run directly. Docs: docs/planner-cli.md.

LETTERS=(a b c d e f g h)   # the letters with an /etc/hosts entry and a certificate
FIRST_PORT="${PLANNER_FIRST_PORT:-6532}"  # PostgreSQL port of letter a; each next letter adds 100
STALE_HOURS=24

# usage_check: print the check help text.
usage_check() {
  cat <<USAGE
Usage: planner check host [letter]

  host            Print the first letter that is off (${LETTERS[*]}). If all are on,
                  free a stale one: remove its worktree, containers and volumes
  host <letter>   Only say whether that letter is on or off
USAGE
}

# host_on <letter>: succeed when something listens on the port of this letter.
host_on() {
  local i
  for i in "${!LETTERS[@]}"; do
    [ "${LETTERS[i]}" != "$1" ] || break
  done
  (exec 3<>"/dev/tcp/127.0.0.1/$((FIRST_PORT + 100 * i))") 2>/dev/null
}

# last_used <project> <dir>: epoch of the newest file, commit or container creation.
# Not the container start: Docker starts every stack again when the machine boots.
last_used() {
  local project=$1 dir=$2
  {
    git -C "$dir" log -1 --format=%ct
    git -C "$dir" ls-files -z --cached --others --exclude-standard | (cd "$dir" && xargs -0 -r stat -c %Y --)
    docker ps -aq --filter "label=com.docker.compose.project=$project" |
      xargs -r docker inspect -f '{{.Created}}' | date -f - +%s
  } 2>/dev/null | sort -n | tail -n 1
}

# stale_reason <project> <dir>: why nobody needs this stack. Prints nothing if it is in use.
stale_reason() {
  local project=$1 dir=$2 state used
  [ -d "$dir" ] || { echo "its folder is gone"; return; }
  state="$(cd "$dir" && gh pr view --json state -q .state 2>/dev/null || true)"
  case "$state" in MERGED|CLOSED) echo "its PR is ${state,,}"; return ;; esac
  used="$(last_used "$project" "$dir" || true)"
  [ -n "$used" ] || return 0
  [ $(($(date +%s) - used)) -lt $((STALE_HOURS * 3600)) ] || echo "unused for ${STALE_HOURS}h"
}

# remove_worktree <dir>: remove the folder and keep the branch. Fails, and removes nothing,
# if a process runs in it, if it is not on a branch, or if git finds uncommitted work.
remove_worktree() {
  local dir=$1 common
  [ -d "$dir" ] || { git -C "$ROOT" worktree prune; return; }
  [ -z "$(find /proc -maxdepth 2 -name cwd \( -lname "$dir" -o -lname "$dir/*" \) 2>/dev/null)" ] || return 1
  git -C "$dir" symbolic-ref -q HEAD >/dev/null || return 1
  common="$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir)" || return 1
  git --git-dir="$common" worktree remove "$dir" 2>/dev/null
}

# free_stack <project> <dir>: stop the stack, then remove its worktree, containers and
# volumes. When the worktree has to stay, the containers and volumes stay too.
free_stack() (
  local project=$1 dir=$2
  cd /   # a compose.yml in the current directory would describe another stack
  log "Stopping $project..."
  docker compose -p "$project" stop || die "could not stop $project"
  if remove_worktree "$dir"; then
    docker compose -p "$project" down -v || die "could not remove $project"
    log "Removed $project and $dir. Its branch is kept."
  else
    log "Kept $dir: it has uncommitted work or is open. $project is only stopped."
  fi
)

# free_stale_host: free the first letter whose stack is stale, and print it.
free_stale_host() {
  local running letter project dir reason
  log "Every letter is on. Looking for a stale one..." >&2
  running="$(docker ps --format '{{.Label "com.docker.compose.project"}}	{{.Label "com.docker.compose.project.working_dir"}}	{{.Labels}}')" ||
    die "could not list the running containers"
  for letter in "${LETTERS[@]}"; do
    project="" dir=""
    IFS=$'\t' read -r project dir _ < <(grep -E "[\`.]$letter\.planner\.local\`" <<<"$running") || true
    [ -n "$project" ] || { log "$letter  in use by something that is not a Planner stack" >&2; continue; }
    reason="$(stale_reason "$project" "$dir")"
    [ -n "$reason" ] || { log "$letter  in use  $dir" >&2; continue; }
    log "$letter  stale, $reason  $dir" >&2
    free_stack "$project" "$dir" >&2
    echo "$letter"
    return
  done
  die "no letter is free: stop one of these stacks first"
}

# cmd_check <args...>: the port check is quick and comes first. Progress goes to stderr, so
# stdout holds only the answer.
cmd_check() {
  local letter
  [ "${1:-}" = host ] && [ $# -le 2 ] || { usage_check >&2; exit 1; }
  if [ $# -eq 2 ]; then
    [[ " ${LETTERS[*]} " == *" $2 "* ]] || die "unknown letter '$2', use one of: ${LETTERS[*]}"
    if host_on "$2"; then echo "$2  on"; else echo "$2  off"; fi
    return
  fi
  for letter in "${LETTERS[@]}"; do
    if ! host_on "$letter"; then
      log "$letter  off, use https://$letter.planner.local" >&2
      echo "$letter"
      return
    fi
    log "$letter  on" >&2
  done
  free_stale_host
}
