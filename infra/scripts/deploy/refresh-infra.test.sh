#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
TEMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TEMP_ROOT"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
assert_contains() { grep -Fq -- "$1" "$MOCK_LOG" || fail "Missing '$1' in $CASE"; }
assert_not_contains() { ! grep -Fq -- "$1" "$MOCK_LOG" || fail "Unexpected '$1' in $CASE"; }
line_of() { grep -nF -- "$1" "$MOCK_LOG" | head -1 | cut -d: -f1; }

mkdir -p "$TEMP_ROOT/bin"
# Running containers use image "old-<service>". A restore tags that id back, which the
# mock records so the service becomes healthy again.
cat > "$TEMP_ROOT/bin/docker" <<'MOCK'
#!/usr/bin/env bash
[[ $1 != compose ]] || printf 'volume=%s ' "$PLANNER_POSTGRES_VOLUME" >> "$MOCK_LOG"
printf 'docker %s\n' "$*" >> "$MOCK_LOG"
last=${*: -1}
case $1 in
  compose)
    if [[ $* == *' config --images '* ]]; then echo "registry/$last"; fi
    if [[ $* == *' pull '* && ${MOCK_FAIL_PULL:-0} == 1 ]]; then exit 1; fi
    ;;
  image)
    service=${last#registry/}
    if [[ ${MOCK_CURRENT:-} == *"$service"* ]]; then echo "old-$service"; else echo "new-$service"; fi
    ;;
  tag) touch "$CASE_ROOT/restored-${2#old-}" ;;
  inspect)
    service=${last#planner-prod-}
    [[ ${MOCK_MISSING:-} != "$service" ]] || exit 1
    case ${3:-} in
      *com.docker.compose.project*) echo planner-production ;;
      '{{.Config.Image}}') echo "${MOCK_POSTGRES_IMAGE:-postgres:18-alpine}" ;;
      '{{.Image}}') echo "old-$service" ;;
      '{{.State.Health.Status}}')
        if [[ ${MOCK_UNHEALTHY:-} == "$service" && ! -e "$CASE_ROOT/restored-$service" ]]; then echo unhealthy; else echo healthy; fi
        ;;
    esac
    ;;
esac
MOCK
printf '#!/usr/bin/env bash\n' > "$TEMP_ROOT/bin/sleep"
chmod +x "$TEMP_ROOT/bin/"*

setup_case() {
  CASE=$1
  export CASE_ROOT="$TEMP_ROOT/$1" MOCK_LOG="$TEMP_ROOT/$1/commands.log"
  mkdir -p "$CASE_ROOT/infra/scripts/"{deploy,backup} "$CASE_ROOT/infra/config/router" "$CASE_ROOT/infra/state"
  touch "$CASE_ROOT/infra/config/router/00-upstreams.conf"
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
for service in redis router postgres; do
  assert_contains "up -d --no-deps --force-recreate --timeout 60 $service"
done
assert_contains 'volume=planner-production_pgdata18 docker compose --project-name planner-production'
assert_not_contains 'docker tag'
(( $(line_of 'db-restore-check --docker dump-file') < $(line_of '--force-recreate') )) || fail "Recreated before the backup was checked"
(( $(line_of '60 router') < $(line_of '60 postgres') )) || fail "PostgreSQL was not last"

setup_case already_current
MOCK_CURRENT='redis router postgres' refresh || fail "Current images failed"
assert_not_contains '--force-recreate'

setup_case patched_database
MOCK_POSTGRES_IMAGE=ghcr.io/thiagobraga/planner-postgres:18-alpine refresh || fail "Patched database was rejected"

setup_case wrong_major
if MOCK_POSTGRES_IMAGE=postgres:16-alpine refresh; then fail "PG16 was accepted"; fi
assert_not_contains 'docker compose'

setup_case missing_container
if MOCK_MISSING=postgres refresh; then fail "A missing database was accepted"; fi
assert_not_contains 'docker compose'

for failing in MOCK_FAIL_PULL MOCK_FAIL_BACKUP MOCK_FAIL_RESTORE_CHECK; do
  setup_case "abort_$failing"
  if env "$failing=1" PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/refresh-infra.sh" > "$CASE_ROOT/output.log" 2>&1; then
    fail "$failing was accepted"
  fi
  assert_not_contains '--force-recreate'
done

for service in redis router postgres; do
  setup_case "unhealthy_$service"
  if MOCK_UNHEALTHY=$service refresh; then fail "Unhealthy $service was accepted"; fi
  assert_contains "docker tag old-$service registry/$service"
  [[ $(grep -Fc -- "--timeout 60 $service" "$MOCK_LOG") == 2 ]] || fail "$service was not recreated on the previous image"
done
setup_case unhealthy_redis_stops
if MOCK_UNHEALTHY=redis refresh; then fail "Unhealthy Redis was accepted"; fi
assert_not_contains '--timeout 60 postgres'

setup_case no_upstreams
rm "$CASE_ROOT/infra/config/router/00-upstreams.conf"
if refresh; then fail "A router without upstreams was accepted"; fi
[[ ! -s $MOCK_LOG ]] || fail "A refresh without upstreams touched Docker"

setup_case locked
exec 8>"$CASE_ROOT/infra/state/.deploy.lock"
flock 8
if refresh; then fail "Refresh ran during a deploy"; fi
[[ ! -s $MOCK_LOG ]] || fail "A locked refresh touched Docker"

echo 'refresh-infra: 14 scenarios passed'
