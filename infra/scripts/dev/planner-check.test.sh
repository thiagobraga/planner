#!/usr/bin/env bash
# Tests for `planner check host`, with real git worktrees and real local ports. Docker and
# gh are stubs: $STACKS holds one running stack per line (letter, project, folder).
set -euo pipefail

PLANNER=$(cd "$(dirname "$0")/../../.." && pwd)/planner
tmp=$(mktemp -d)
listener="" sleeper=""
trap 'kill $listener $sleeper 2>/dev/null || true; rm -rf "$tmp"' EXIT
export HOME="$tmp/home" STACKS="$tmp/stacks" CALLS="$tmp/calls" PATH="$tmp/bin:$PATH" PRS="$tmp/prs"
export PLANNER_FIRST_PORT=26532
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
mkdir -p "$tmp/bin" "$HOME/.local/bin" "$PRS"
ln -s "$PLANNER" "$HOME/.local/bin/planner"

cat > "$tmp/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  ps\ -aq*) echo container ;;
  ps*) echo "ps" >> "$CALLS"
       while read -r letter project dir; do
         printf '%s\t%s\ttraefik.http.routers.x.rule=Host(`%s.planner.local`),other=1\n' "$project" "$dir" "$letter"
       done < "$STACKS" ;;
  inspect*Created*) date -u -d "${FAKE_CREATED:-3 days ago}" +%Y-%m-%dT%H:%M:%S.123456789Z ;;
  "compose -p "*) echo "${*:4} $3" >> "$CALLS" ;;
  *) echo "unexpected docker $*" >&2; exit 1 ;;
esac
STUB
cat > "$tmp/bin/gh" <<'STUB'
#!/usr/bin/env bash
[[ ${FAKE_GH_FAILS:-0} != 1 ]] || exit 1
cat "$PRS/${PWD##*/}" 2>/dev/null
STUB
chmod +x "$tmp/bin/"*

REPO="$tmp/repo"
mkdir -p "$REPO/api" "$REPO/app"
touch "$REPO/compose.yml"; echo .env > "$REPO/.gitignore"
git -C "$REPO" init -q -b main
git -C "$REPO" add compose.yml .gitignore
git -C "$REPO" commit -qm init
cd "$REPO"

fail() { echo "FAIL (line ${BASH_LINENO[*]}): $*" >&2; cat "$tmp/err" >&2 2>/dev/null || true; exit 1; }
# listen <letters>: hold the ports of these letters, and of no others.
listen() {
  [[ -z $listener ]] || { kill "$listener"; wait "$listener" 2>/dev/null || true; }
  rm -f "$tmp/ready"
  python3 -I -c '
import signal, socket, sys
held = []
for letter in sys.argv[2]:
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("127.0.0.1", 26532 + 100 * (ord(letter) - ord("a")))); s.listen(); held.append(s)
open(sys.argv[1], "w").close()
signal.pause()' "$tmp/ready" "$1" & listener=$!
  until [[ -e $tmp/ready ]]; do kill -0 "$listener" || fail "could not open the test ports"; sleep 0.05; done
}
# stack <letter> <age> [pr state]: a running stack whose files and commit have that age.
stack() {
  local dir="$tmp/tree-$1"
  git worktree add -q -b "feat/$1" "$dir" main
  echo SECRET=x > "$dir/.env"
  GIT_COMMITTER_DATE="$(date -d "$2" +%s) +0000" git -C "$dir" commit -q --allow-empty -m work
  touch -d "$2" "$dir/compose.yml" "$dir/.gitignore"
  [[ -z ${3:-} ]] || echo "$3" > "$PRS/tree-$1"
  echo "$1 planner-$1 $dir" >> "$STACKS"
}
# full <age of b> [pr state of b]: eight running stacks. Only b can be stale.
full() {
  : > "$STACKS"; : > "$CALLS"; rm -rf "${tmp:?}"/tree-* "${PRS:?}"/*
  git worktree prune
  git for-each-ref --format='%(refname:short)' refs/heads/feat | xargs -r git branch -qD
  stack a '1 hour ago' OPEN; stack b "$@"
  for l in c d e f g h; do stack "$l" '1 hour ago'; done
}
expect() { # expect <letter> <docker calls>
  local got
  got=$(bash "$PLANNER" check host 2> "$tmp/err") || fail "planner check host failed"
  [[ $got == "$1" ]] || fail "expected letter $1, got '$got'"
  [[ $(paste -sd, "$CALLS") == "$2" ]] || fail "expected docker calls '$2', got: $(paste -sd, "$CALLS")"
}
expect_none() { # every stack is in use
  if bash "$PLANNER" check host > "$tmp/out" 2> "$tmp/err"; then fail "a letter was given: $(<"$tmp/out")"; fi
  [[ ! -s $tmp/out && $(<"$CALLS") == ps ]] || fail "a stack was touched: $(<"$CALLS")"
}
FREED='ps,stop planner-b,down -v planner-b'
STOPPED='ps,stop planner-b'
removed() {
  [[ ! -e "$tmp/tree-b" ]] || fail "the worktree is still there"
  ! grep -q tree-b <<<"$(git worktree list)" || fail "git still lists the worktree"
  git rev-parse -q --verify feat/b >/dev/null || fail "the branch was deleted"
  [[ -d "$tmp/tree-a" && -d "$tmp/tree-c" ]] || fail "an active worktree was removed"
}

# The quick check stops at the first letter that is off, without Docker.
: > "$STACKS"; : > "$CALLS"
listen abd; expect c ''
grep -q 'a  *on' "$tmp/err" && grep -q 'c  *off' "$tmp/err" || fail "the letters were not printed"
if grep -q 'd  *on' "$tmp/err"; then fail "the check went past the first free letter"; fi
[[ $(bash "$PLANNER" check host a) == *on ]] || fail "a is on"
[[ $(bash "$PLANNER" check host c) == *off ]] || fail "c is off"
for bad in "check" "check host z" "check host a b" "check port"; do
  # shellcheck disable=SC2086
  if bash "$PLANNER" $bad > "$tmp/out" 2>&1; then fail "'$bad' was accepted"; fi
done

# With every letter on, a stale stack gives up its letter, worktree and volumes, not its branch.
listen abcdefgh
full '1 hour ago' MERGED; expect b "$FREED"; removed
full '1 hour ago' CLOSED; expect b "$FREED"; removed
full '2 days ago' OPEN; expect b "$FREED"; removed
full '1 hour ago'; rm -rf "$tmp/tree-b"; expect b "$FREED"; removed

# Work that exists only in the folder keeps the folder and the volumes.
full '1 hour ago' MERGED; echo x > "$tmp/tree-b/new"; expect b "$STOPPED"
[[ -f "$tmp/tree-b/new" ]] || fail "an untracked file was deleted"
full '1 hour ago' MERGED; echo x >> "$tmp/tree-b/compose.yml"; expect b "$STOPPED"
[[ -s "$tmp/tree-b/compose.yml" ]] || fail "an uncommitted change was deleted"
full '1 hour ago' MERGED; git -C "$tmp/tree-b" checkout -q --detach; expect b "$STOPPED"
[[ -d "$tmp/tree-b" ]] || fail "a worktree without a branch was removed"
full '1 hour ago' MERGED
(cd "$tmp/tree-b" && exec sleep 60) & sleeper=$!
sleep 0.2
expect b "$STOPPED"
[[ -d "$tmp/tree-b" ]] || fail "a worktree was removed under a running process"
kill "$sleeper"

# Any recent sign of use keeps a stack: a new file, a commit, a created container.
full '1 hour ago'; expect_none
grep -q 'tree-h' "$tmp/err" || fail "the stacks in use were not listed"
full '2 days ago'; touch "$tmp/tree-b/new"; expect_none
full '2 days ago'; git -C "$tmp/tree-b" commit -q --allow-empty -m y; expect_none
full '2 days ago'; FAKE_CREATED='1 hour ago' expect_none

# Without an answer from GitHub, only age counts.
full '1 hour ago' MERGED; FAKE_GH_FAILS=1 expect_none

echo 'planner-check.test.sh: ok'
