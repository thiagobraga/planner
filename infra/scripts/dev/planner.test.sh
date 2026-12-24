#!/usr/bin/env bash
# Tests for the root `planner` CLI. Docker and curl are replaced by stubs that
# log their arguments, so nothing here touches a real stack.
set -euo pipefail

SCRIPT=$(cd "$(dirname "$0")/../../.." && pwd)/planner
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

repo="$tmp/repo"
bin="$tmp/bin"
mkdir -p "$repo/api" "$repo/app" "$bin" "$tmp/home"
touch "$repo/compose.yml"
printf '{\n  "version": "9.9.9"\n}\n' > "$repo/package.json"
printf 'COMPOSE_PROJECT_NAME=planner-test\nAPP_SUBDOMAIN=t\n' > "$repo/.env"
git -C "$repo" init -q

export FAKE_LOG="$tmp/calls.log"
export HOME="$tmp/home"
export XDG_STATE_HOME="$tmp/state"
export PATH="$bin:$PATH"

cat > "$bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "docker|$PWD|COMPOSE_PROFILES=${COMPOSE_PROFILES:-}|$*" >> "$FAKE_LOG"
case " $* " in
  *" ps "*) echo "{\"State\":\"running\",\"Health\":\"${FAKE_HEALTH:-healthy}\"}" ;;
  *" config "*) printf 'api\napp\npgadmin\n' ;;
  *" exec "*) echo 0 ;;
esac
STUB
cat > "$bin/curl" <<'STUB'
#!/usr/bin/env bash
echo "curl|$*" >> "$FAKE_LOG"
case " $* " in *" -w "*) printf '200' ;; esac
STUB
chmod +x "$bin/docker" "$bin/curl"

planner() { (cd "$repo" && bash "$SCRIPT" "$@"); }
fail() { echo "FAIL: $1" >&2; [ -f "$tmp/out" ] && cat "$tmp/out" >&2; exit 1; }
expect_out() { grep -qF -- "$1" "$tmp/out" || fail "output lacks: $1"; }
expect_call() { grep -qF -- "$1" "$FAKE_LOG" || { cat "$FAKE_LOG" >&2; fail "no call with: $1"; }; }
expect_no_call() { if grep -qF -- "$1" "$FAKE_LOG" 2>/dev/null; then fail "unexpected call: $1"; fi; }
expect_fail() { if planner "${@:2}" > "$tmp/out" 2>&1; then fail "expected failure: ${*:2}"; fi; expect_out "$1"; }
reset_log() { : > "$FAKE_LOG"; }

# Version and help.
planner > "$tmp/out" 2>&1; expect_out "9.9.9"
planner -v > "$tmp/out" 2>&1; expect_out "9.9.9"
planner -h > "$tmp/out" 2>&1; expect_out "Usage: planner"

# Invalid input.
expect_fail "unknown option 'bogus'" bogus
expect_fail "only one command" up down
expect_fail "only one target" up app site
expect_fail "verify needs a subcommand" verify

# Stack commands run in the repo the shell is in, per target.
reset_log; planner up > "$tmp/out" 2>&1
expect_call "docker|$repo|COMPOSE_PROFILES=|compose up -d"
reset_log; planner up debug > "$tmp/out" 2>&1
expect_call "compose --profile debug up -d"
reset_log; planner up site > "$tmp/out" 2>&1
expect_call "COMPOSE_PROFILES=site|compose up -d site"
reset_log; planner down site > "$tmp/out" 2>&1
expect_call "COMPOSE_PROFILES=site|compose down --timeout=0 site"
reset_log; planner down > "$tmp/out" 2>&1
expect_call "compose down --timeout=0"
expect_no_call "-v"
expect_no_call "--volumes"
reset_log; planner build site > "$tmp/out" 2>&1
expect_call "compose build site"

# Health waits for running and healthy, and gives up.
planner health > "$tmp/out" 2>&1; expect_out "Healthy"
reset_log; planner health debug > "$tmp/out" 2>&1
expect_call "compose --profile debug config --services"
if FAKE_HEALTH=starting PLANNER_HEALTH_TIMEOUT=1 planner health > "$tmp/out" 2>&1; then fail "health should time out"; fi
expect_out "not healthy after 1s"

# The link in PATH is created once and never moved to another checkout.
[ -L "$HOME/.local/bin/planner" ] || fail "link was not created"
other="$tmp/other-planner"; touch "$other"
ln -sf "$other" "$HOME/.local/bin/planner"
planner -v > "$tmp/out" 2>&1
[ "$(readlink "$HOME/.local/bin/planner")" = "$other" ] || fail "link was re-pointed"

# Verify: one throwaway user per checkout.
state="$XDG_STATE_HOME/planner/planner-test"
expect_fail "planner verify register" verify api GET /views/inbox

mkdir -p "$state" "$repo/app/dist/screenshots/2026-01-01-test"
printf 'EMAIL=verify-a1@example.com\n' > "$state/run.env"
printf 't.local\tFALSE\t/\tFALSE\t0\tplanner_csrf\ttok-a1%%3Ahmac\n' > "$state/cookies.txt"
echo proof > "$repo/app/dist/screenshots/2026-01-01-test/shot.png"

expect_fail "planner verify cleanup" verify register

reset_log; planner verify api POST /tasks '{"title":"x"}' > "$tmp/out" 2>&1
expect_call "$state/cookies.txt"
expect_call "X-XSRF-TOKEN: tok-a1"

reset_log; planner verify sql "SELECT 1" > "$tmp/out" 2>&1
expect_call "default_transaction_read_only=on"

reset_log; planner verify cleanup > "$tmp/out" 2>&1
[ ! -e "$state/run.env" ] || fail "user state was kept"
[ -f "$repo/app/dist/screenshots/2026-01-01-test/shot.png" ] || fail "evidence was removed"
expect_call "-X DELETE https://t.local/api/v1/account"

echo "planner.test.sh: ok"
