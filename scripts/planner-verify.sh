#!/bin/bash

# planner verify - a throwaway user to check the app with. One per checkout.
# Sourced by ./planner, never run directly. Docs: docs/planner-cli.md.

# usage_verify: print the verify help text.
usage_verify() {
  cat <<USAGE
Usage: planner verify <subcommand>

  register                Create the throwaway user and log it in
  doctor                  Check that the stack is worth driving
  api METHOD PATH [JSON]  Call the API as that user
  sql "QUERY"             Read-only query against this stack's database
  cleanup                 Delete that user (screenshots are kept)
USAGE
}

# state_dir: holds run.env (the user) and cookies.txt (its login, for curl).
state_dir() {
  echo "${XDG_STATE_HOME:-$HOME/.local/state}/planner/$PROJECT"
}

# load_user: read the registered user into EMAIL and JAR.
load_user() {
  local file="$(state_dir)/run.env"
  [ -f "$file" ] || die "no test user: run planner verify register"
  # shellcheck disable=SC1090
  . "$file"
  JAR="$(state_dir)/cookies.txt"
}

# csrf_token: the CSRF token from the cookie file. The cookie is
# "<token>:<hmac>", URL-encoded by the API; the header carries only the token.
csrf_token() {
  awk '$6 ~ /planner_csrf$/ {print $7}' "$JAR" | tail -1 | sed -E 's/(%3A|:)[^%:]*$//I' | tr -d '\n'
}

# psql_query <query>: run a read-only query in this stack's database.
psql_query() {
  "${COMPOSE[@]}" exec -T -e PGOPTIONS='-c default_transaction_read_only=on' postgres \
    sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -c "$1"' _ "$1"
}

# verify_register: create a throwaway user, log in, and write the run state.
# The user's timezone is the host's, because the browser parses "today" in its
# own zone and the API uses the user's; override with PLANNER_TZ.
verify_register() {
  local id email tz dir
  dir="$(state_dir)"
  [ ! -f "$dir/run.env" ] || die "a test user already exists: run planner verify cleanup"
  id="$(date +%H%M%S)-$(head -c3 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  email="verify-$id@example.com"
  tz="${PLANNER_TZ:-$(timedatectl show -p Timezone --value 2>/dev/null || true)}"
  tz="${tz:-UTC}"
  (umask 077 && mkdir -p "$dir" && : > "$dir/cookies.txt")
  curl -sSk -f -X POST "$API/auth/register" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$VERIFY_PASSWORD\",\"displayName\":\"Verify $id\",\"timeZone\":\"$tz\"}" >/dev/null ||
    { rm -rf "$dir"; die "register failed (is the stack up? planner verify doctor)"; }
  curl -sSk -f -c "$dir/cookies.txt" -X POST "$API/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$VERIFY_PASSWORD\"}" >/dev/null
  # /auth is CSRF-exempt; the first safe GET elsewhere sets the CSRF cookie.
  curl -sSk -f -b "$dir/cookies.txt" -c "$dir/cookies.txt" "$API/views/inbox" >/dev/null
  printf 'EMAIL=%q\n' "$email" > "$dir/run.env"
  echo "email=$email"
  echo "password=$VERIFY_PASSWORD"
  echo "timezone=$tz"
  echo "base=$BASE"
}

# verify_doctor: read-only check that this stack is worth driving, including the
# test user's session when there is one. Exits 1 when a check fails.
verify_doctor() {
  local fail=0
  check() { if eval "$2" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }
  mount() { docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}}{{end}}{{end}}' "$PROJECT-$1"; }
  echo "root=$ROOT branch=$(git -C "$ROOT" branch --show-current) head=$(git -C "$ROOT" rev-parse --short HEAD) project=$PROJECT base=$BASE"
  check "containers $PROJECT-api and $PROJECT-app healthy" \
    '[ "$(docker inspect -f "{{.State.Health.Status}}" "$PROJECT-api" "$PROJECT-app" | sort -u)" = healthy ]'
  check "$PROJECT-app serves this checkout ($ROOT/app)" '[ "$(mount app)" = "$ROOT/app" ]'
  check "$PROJECT-api serves this checkout ($ROOT/api)" '[ "$(mount api)" = "$ROOT/api" ]'
  check "$SUBDOMAIN.local resolves to 127.0.0.1 (/etc/hosts)" \
    'grep -Eq "^127\.0\.0\.1[[:space:]].*(^|[[:space:]])$SUBDOMAIN\.local([[:space:]]|\$)" /etc/hosts'
  check "GET $API/health is 200 through traefik" '[ "$(curl -sk -o /dev/null -w "%{http_code}" "$API/health")" = 200 ]'
  check "GET $BASE/ is 200 through traefik" '[ "$(curl -sk -o /dev/null -w "%{http_code}" "$BASE/")" = 200 ]'
  check "postgres answers" '"${COMPOSE[@]}" exec -T postgres sh -c "pg_isready -U \"\$POSTGRES_USER\""'
  if [ -f "$(state_dir)/run.env" ]; then
    load_user
    check "session of $EMAIL is valid" '[ "$(curl -sk -b "$JAR" -o /dev/null -w "%{http_code}" "$API/auth/me")" = 200 ]'
  fi
  return "$fail"
}

# verify_api <method> <path> [json]: call the API as the test user. Writes
# send the CSRF header. Prints the body, then the HTTP status.
verify_api() {
  local method=${1:?usage: planner verify api METHOD PATH [JSON]} path=${2:?usage: planner verify api METHOD PATH [JSON]} body=${3:-}
  load_user
  local args=(-sSk -b "$JAR" -c "$JAR" -X "$method" "$API$path" -w '\nHTTP %{http_code}\n')
  case "$method" in GET|HEAD) ;; *) args+=(-H "X-XSRF-TOKEN: $(csrf_token)") ;; esac
  [ -n "$body" ] && args+=(-H 'Content-Type: application/json' -d "$body")
  curl "${args[@]}"
}

# verify_cleanup: delete the test user through its own session and forget it
# once the row is gone. Screenshots stay.
verify_cleanup() {
  load_user
  local code left
  code="$(curl -sSk -b "$JAR" -c "$JAR" -X DELETE "$API/account" -H "X-XSRF-TOKEN: $(csrf_token)" \
    -H 'Content-Type: application/json' -d '{}' -o /dev/null -w '%{http_code}')"
  echo "DELETE /account -> $code"
  left="$(psql_query "SELECT count(*) FROM users WHERE email = '$EMAIL'" | tr -d '[:space:]')"
  [ "$left" = 0 ] || die "$EMAIL was not deleted, state kept in $(state_dir)"
  rm -f "$(state_dir)/run.env" "$JAR"
  echo "deleted $EMAIL"
}

# cmd_verify <subcommand> [args]: dispatch the verify subcommands.
cmd_verify() {
  local sub=${1:-}
  [ -n "$sub" ] || { usage_verify >&2; die "verify needs a subcommand"; }
  shift
  cd "$ROOT"
  case "$sub" in
    register) verify_register ;;
    doctor) verify_doctor ;;
    api) verify_api "$@" ;;
    sql) psql_query "${1:?usage: planner verify sql QUERY}" ;;
    cleanup) verify_cleanup ;;
    *) usage_verify >&2; die "unknown verify subcommand '$sub'" ;;
  esac
}
