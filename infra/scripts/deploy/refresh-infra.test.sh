#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
TEMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TEMP_ROOT"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
assert_contains() { grep -Fq -- "$1" "$MOCK_LOG" || fail "Missing '$1' in $CASE"; }
assert_not_contains() { ! grep -Fq -- "$1" "$MOCK_LOG" || fail "Unexpected '$1' in $CASE"; }
assert_output() { grep -Fq -- "$1" "$CASE_ROOT/output.log" || fail "Missing output '$1' in $CASE"; }
assert_running() {
  local actual
  actual=$(<"$CASE_ROOT/state/running-$1")
  [[ $actual == "$2" ]] || fail "$1 runs $actual instead of $2 in $CASE"
}
assert_no_markers() { ! compgen -G "$CASE_ROOT/state/tag-*-previous" >/dev/null || fail "An unfinished refresh was left in $CASE"; }
line_of() { grep -nF -- "$1" "$MOCK_LOG" | head -1 | cut -d: -f1; }

mkdir -p "$TEMP_ROOT/bin"
# Keeps the image id behind each tag and each running container in files. Containers start on
# "old-<service>" and a pull points "registry/<service>" at "new-<service>".
cat > "$TEMP_ROOT/bin/docker" <<'MOCK'
#!/usr/bin/env bash
[[ $1 != compose ]] || printf 'volume=%s ' "$PLANNER_POSTGRES_VOLUME" >> "$MOCK_LOG"
printf 'docker %s\n' "$*" >> "$MOCK_LOG"
last=${*: -1}
tag_file() { echo "$CASE_ROOT/state/tag-${1#registry/}"; }
running() { cat "$CASE_ROOT/state/running-$1"; }
broken() { [[ ${1:-} == "$2" && $(running "$2") == "new-$2" ]]; }
case $1 in
  compose)
    if [[ $* == *' config --images '* ]]; then echo "registry/$last"; fi
    if [[ $* == *' pull '* ]]; then
      [[ ${MOCK_FAIL_PULL:-0} != 1 ]] || exit 1
      for service in router redis postgres; do
        if [[ ${MOCK_CURRENT:-} == *"$service"* ]]; then id="old-$service"; else id="new-$service"; fi
        echo "$id" > "$(tag_file "registry/$service")"
      done
    fi
    if [[ $* == *' up '* ]]; then
      cp "$(tag_file "registry/$last")" "$CASE_ROOT/state/running-$last"
      if broken "${MOCK_INTERRUPT:-}" "$last"; then kill "-${MOCK_SIGNAL:-TERM}" "$PPID"; fi
    fi
    ;;
  image) cat "$(tag_file "$last")" 2>/dev/null ;;
  tag)
    if [[ -f $(tag_file "$2") ]]; then id=$(<"$(tag_file "$2")"); else id=$2; fi
    echo "$id" > "$(tag_file "$3")"
    ;;
  rmi) rm "$(tag_file "$last")" ;;
  exec)
    for service in router redis postgres; do
      if broken "${MOCK_API_DOWN:-}" "$service"; then exit 1; fi
    done
    ;;
  inspect)
    service=${last#planner-prod-}
    [[ ${MOCK_MISSING:-} != "$service" ]] || exit 1
    case ${3:-} in
      *com.docker.compose.project*) echo planner-production ;;
      '{{.Config.Image}}') echo "${MOCK_POSTGRES_IMAGE:-postgres:18-alpine}" ;;
      '{{.Image}}') running "$service" ;;
      '{{.State.Health.Status}}')
        if broken "${MOCK_UNHEALTHY:-}" "$service"; then echo unhealthy; else echo healthy; fi
        ;;
    esac
    ;;
esac
MOCK
printf '#!/usr/bin/env bash\n' > "$TEMP_ROOT/bin/sleep"
chmod +x "$TEMP_ROOT/bin/"*

scenarios=0
setup_case() {
  CASE=$1
  scenarios=$((scenarios + 1))
  export CASE_ROOT="$TEMP_ROOT/$1" MOCK_LOG="$TEMP_ROOT/$1/commands.log"
  mkdir -p "$CASE_ROOT/infra/scripts/"{deploy,backup} "$CASE_ROOT/infra/config/router" "$CASE_ROOT/infra/state" "$CASE_ROOT/state"
  touch "$CASE_ROOT/infra/config/router/00-upstreams.conf"
  for service in router redis postgres; do echo "old-$service" > "$CASE_ROOT/state/running-$service"; done
  cp "$SCRIPT_DIR/"{refresh-infra,prod-postgres}.sh "$CASE_ROOT/infra/scripts/deploy/"
  cat > "$CASE_ROOT/infra/scripts/backup/db-backup.sh" <<'STUB'
echo db-backup >> "$MOCK_LOG"
[[ ${MOCK_FAIL_BACKUP:-0} != 1 ]] || exit 1
echo dump-file
STUB
  cat > "$CASE_ROOT/infra/scripts/backup/db-restore-check.sh" <<'STUB'
echo "db-restore-check $*" >> "$MOCK_LOG"
[[ ${MOCK_FAIL_RESTORE_CHECK:-0} != 1 ]] || exit 1
STUB
  : > "$MOCK_LOG"
}
refresh() { PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/refresh-infra.sh" > "$CASE_ROOT/output.log" 2>&1; }

setup_case all_services
refresh || fail "Refresh failed"
for service in router redis postgres; do
  assert_contains "up -d --no-deps --force-recreate --timeout 60 $service"
  assert_running "$service" "new-$service"
done
assert_no_markers
assert_contains 'volume=planner-production_pgdata18 docker compose --project-name planner-production'
(( $(line_of 'db-restore-check --docker dump-file') < $(line_of '--force-recreate') )) || fail "Recreated before the backup was checked"
(( $(line_of '60 router') < $(line_of '60 redis') )) || fail "The router was not first"
(( $(line_of '60 redis') < $(line_of '60 postgres') )) || fail "PostgreSQL was not last"

setup_case already_current
MOCK_CURRENT='redis router postgres' refresh || fail "Current images failed"
assert_not_contains '--force-recreate'

setup_case current_but_unhealthy
echo new-redis > "$CASE_ROOT/state/running-redis"
if MOCK_UNHEALTHY=redis refresh; then fail "A broken service on the current image was accepted"; fi
assert_contains '--timeout 60 redis'

setup_case patched_database
MOCK_POSTGRES_IMAGE=ghcr.io/thiagobraga/planner-postgres:18-alpine refresh || fail "Patched database was rejected"

setup_case wrong_major
if MOCK_POSTGRES_IMAGE=postgres:16-alpine refresh; then fail "PG16 was accepted"; fi
assert_not_contains 'docker compose'

setup_case missing_container
if MOCK_MISSING=postgres refresh; then fail "A missing database was accepted"; fi
assert_output 'planner-prod-postgres does not exist; run a deploy first'
assert_not_contains 'docker compose'

setup_case no_upstreams
rm "$CASE_ROOT/infra/config/router/00-upstreams.conf"
if refresh; then fail "A router without upstreams was accepted"; fi
[[ ! -s $MOCK_LOG ]] || fail "A refresh without upstreams touched Docker"

for failing in MOCK_FAIL_PULL MOCK_FAIL_BACKUP MOCK_FAIL_RESTORE_CHECK; do
  setup_case "abort_$failing"
  if env "$failing=1" PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/refresh-infra.sh" > "$CASE_ROOT/output.log" 2>&1; then
    fail "$failing was accepted"
  fi
  assert_not_contains '--force-recreate'
done

for service in router redis postgres; do
  for problem in MOCK_UNHEALTHY MOCK_API_DOWN MOCK_INTERRUPT; do
    setup_case "${problem}_$service"
    if env "$problem=$service" PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/refresh-infra.sh" > "$CASE_ROOT/output.log" 2>&1; then
      fail "$problem on $service was accepted"
    fi
    assert_running "$service" "old-$service"
    assert_no_markers
    [[ $service == postgres ]] || assert_running postgres old-postgres
  done
done

setup_case killed_then_run_again
if MOCK_INTERRUPT=redis MOCK_SIGNAL=KILL refresh; then fail "A killed refresh succeeded"; fi
assert_running redis new-redis
: > "$MOCK_LOG"
if MOCK_UNHEALTHY=redis refresh; then fail "The broken image was accepted on the second run"; fi
(( $(line_of '60 redis') < $(line_of 'db-backup') )) || fail "The unfinished refresh was not undone first"
assert_running redis old-redis
assert_no_markers
refresh || fail "Refresh failed after recovery"
assert_running redis new-redis
assert_running postgres new-postgres

setup_case locked
exec 8>"$CASE_ROOT/infra/state/.deploy.lock"
flock 8
if refresh; then fail "Refresh ran during a deploy"; fi
[[ ! -s $MOCK_LOG ]] || fail "A locked refresh touched Docker"

echo "refresh-infra: $scenarios scenarios passed"
