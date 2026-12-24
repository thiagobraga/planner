#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
TEMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TEMP_ROOT"' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
assert_contains() { grep -Fq -- "$1" "$2" || fail "Missing '$1' in $2"; }
assert_not_contains() { ! grep -Fq -- "$1" "$2" || fail "Unexpected '$1' in $2"; }

mkdir -p "$TEMP_ROOT/bin"
cat > "$TEMP_ROOT/bin/docker" <<'MOCK'
#!/usr/bin/env bash
printf 'docker %s\n' "$*" >> "$MOCK_LOG"
case "$1" in
  compose)
    if [[ $* == *' run --rm --no-deps -T network-init' ]]; then
      touch "$CASE_ROOT/network-planner-prod-backend" "$CASE_ROOT/network-planner-prod-egress"
    fi
    if [[ ${MOCK_REQUIRE_NETWORKS:-0} == 1 && $* == *' up -d --no-deps api' ]]; then
      [[ -f "$CASE_ROOT/network-planner-prod-backend" && -f "$CASE_ROOT/network-planner-prod-egress" ]] || exit 1
    fi
    if [[ $* == *' router nginx -t' && ${MOCK_FAIL_ROUTER_CONFIG:-0} == 1 ]]; then exit 1; fi
    if [[ $* == *' --force-recreate router' ]]; then
      echo "$CASE_ROOT/infra/config/router" > "$CASE_ROOT/router-mount"
      rm -f "$CASE_ROOT/router-stopped"
      if [[ ${MOCK_FAIL_FIRST_RECREATE:-0} == 1 && ! -e "$CASE_ROOT/recreate-failed" ]]; then
        touch "$CASE_ROOT/recreate-failed" "$CASE_ROOT/router-stopped"
        exit 1
      fi
    fi
    ;;
  inspect)
    if [[ $3 == *.Mounts* ]]; then
      cat "$CASE_ROOT/router-mount"
    elif [[ $3 == *com.docker.compose.project* ]]; then
      if [[ -n ${MOCK_SHARED_PROJECT:-} ]]; then echo "$MOCK_SHARED_PROJECT"; else exit 1; fi
    elif [[ $3 == '{{.Config.Image}}' ]]; then
      [[ -n ${MOCK_POSTGRES_IMAGE:-} ]] || exit 1
      echo "$MOCK_POSTGRES_IMAGE"
    elif [[ $3 == '{{.State.Health.Status}}' ]]; then
      if [[ ${MOCK_FAIL_SHARED:-0} == 1 && ${*: -1} == planner-prod-redis ]]; then
        echo unhealthy
      else
        echo healthy
      fi
    elif [[ ${*: -1} == planner-prod-router ]]; then
      if [[ -e "$CASE_ROOT/router-stopped" ]]; then echo false; else echo true; fi
    elif [[ ${*: -1} == planner-prod-app && ${MOCK_LEGACY:-0} == 1 ]]; then
      echo true
    elif [[ ${*: -1} == planner-blue-* || ${*: -1} == planner-green-* ]]; then
      echo true
    else
      exit 1
    fi
    ;;
  volume)
    [[ ${MOCK_TARGET_VOLUME:-0} == 1 ]] || exit 1
    ;;
  wait)
    if [[ ${MOCK_FAIL_MIGRATION:-0} == 1 ]]; then echo 1; else echo 0; fi
    ;;
  exec)
    if [[ $2 == planner-prod-router && -e "$CASE_ROOT/router-stopped" ]]; then exit 1; fi
    if [[ ${MOCK_FAIL_HEALTH:-0} == 1 && $2 == planner-green-api && $3 == wget ]]; then exit 1; fi
    ;;
esac
MOCK
cat > "$TEMP_ROOT/bin/curl" <<'MOCK'
#!/usr/bin/env bash
printf 'curl %s\n' "$*" >> "$MOCK_LOG"
[[ ${MOCK_FAIL_PUBLIC:-0} != 1 && ! -e "$CASE_ROOT/router-stopped" ]] || exit 1
for ((i=1; i<=$#; i++)); do
  if [[ ${!i} == --dump-header ]]; then
    j=$((i+1))
    color=${MOCK_STALE_COLOR:-$(sed -n 's/.*default \(blue\|green\);.*/\1/p' "$(<"$CASE_ROOT/router-mount")/00-upstreams.conf")}
    printf 'HTTP/1.1 200 OK\r\nX-Planner-Color: %s\r\n' "$color" > "${!j}"
  fi
done
MOCK
cat > "$TEMP_ROOT/bin/sleep" <<'MOCK'
#!/usr/bin/env bash
exit 0
MOCK
chmod +x "$TEMP_ROOT/bin/"*

setup_case() {
  CASE_ROOT="$TEMP_ROOT/$1"
  mkdir -p "$CASE_ROOT/infra/scripts/"{deploy,backup} "$CASE_ROOT/infra/config/router" "$CASE_ROOT/infra/state"
  cp "$SCRIPT_DIR/"{blue-green-deploy,prod-postgres}.sh "$CASE_ROOT/infra/scripts/deploy/"
  # The real db scripts have their own tests against postgres; here they only record calls.
  cat > "$CASE_ROOT/infra/scripts/backup/db-backup.sh" <<'STUB'
printf 'db-backup %s\n' "$*" >> "$MOCK_LOG"
[[ ${MOCK_FAIL_BACKUP:-0} != 1 ]] || exit 1
echo "$CASE_ROOT/infra/state/backups/20260101T000000Z-$BACKUP_SHA.dump"
STUB
  cat > "$CASE_ROOT/infra/scripts/backup/db-restore-check.sh" <<'STUB'
printf 'db-restore-check %s\n' "$*" >> "$MOCK_LOG"
[[ ${MOCK_FAIL_RESTORE_CHECK:-0} != 1 ]] || exit 1
STUB
  touch "$CASE_ROOT/"compose.prod{,.color}.yml
  printf 'server {}\n' > "$CASE_ROOT/infra/config/router/10-router.conf"
  echo "$CASE_ROOT/infra/config/router" > "$CASE_ROOT/router-mount"
  export MOCK_LOG="$CASE_ROOT/commands.log"
  export CASE_ROOT
  : > "$MOCK_LOG"
  unset MOCK_LEGACY MOCK_FAIL_HEALTH MOCK_FAIL_PUBLIC MOCK_STALE_COLOR MOCK_FAIL_SHARED MOCK_FAIL_MIGRATION MOCK_SHARED_PROJECT MOCK_REQUIRE_NETWORKS MOCK_FAIL_BACKUP MOCK_FAIL_RESTORE_CHECK MOCK_POSTGRES_IMAGE MOCK_TARGET_VOLUME MOCK_FAIL_ROUTER_CONFIG MOCK_FAIL_FIRST_RECREATE PUBLIC_URL || true
}

run_deploy() {
  CORS_ORIGIN=https://planner.example.test PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/blue-green-deploy.sh" \
    0123456789abcdef0123456789abcdef01234567 > "$CASE_ROOT/output.log" 2>&1
}

setup_case normal
echo blue > "$CASE_ROOT/infra/state/.active-color"
echo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > "$CASE_ROOT/infra/state/.active-image"
export MOCK_SHARED_PROJECT=planner-production
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
run_deploy || fail "Normal deployment failed"
assert_contains 'docker compose --project-name planner-production -f compose.prod.yml up -d --no-recreate postgres redis' "$MOCK_LOG"
[[ $(<"$CASE_ROOT/infra/state/.active-color") == green ]] || fail "Active color was not committed"
[[ $(<"$CASE_ROOT/infra/state/.previous-image") == aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ]] || fail "Previous image was not recorded"
[[ $(<"$CASE_ROOT/infra/state/.active-image") == 0123456789abcdef0123456789abcdef01234567 ]] || fail "Active image was not recorded"
assert_contains 'planner-green-app:80' "$CASE_ROOT/infra/config/router/00-upstreams.conf"
assert_contains 'default green;' "$CASE_ROOT/infra/config/router/00-upstreams.conf"
assert_contains 'docker exec planner-prod-router nginx -s reload' "$MOCK_LOG"
assert_contains 'docker stop -t 15 planner-blue-api' "$MOCK_LOG"
assert_contains 'curl --fail --silent --show-error --max-time 5 --dump-header' "$MOCK_LOG"
assert_contains 'https://planner.example.test/api/v1/health' "$MOCK_LOG"
api_start=$(grep -n 'up -d --no-deps api$' "$MOCK_LOG" | head -1 | cut -d: -f1)
app_start=$(grep -n 'up -d --no-deps app$' "$MOCK_LOG" | head -1 | cut -d: -f1)
[[ $api_start -lt $app_start ]] || fail "App started before its API"
verify_line=$(grep -n 'curl .*api/v1/health' "$MOCK_LOG" | tail -1 | cut -d: -f1)
stop_line=$(grep -n 'docker stop -t 15 planner-blue-app' "$MOCK_LOG" | head -1 | cut -d: -f1)
(( verify_line < stop_line )) || fail "Old color stopped before public verification"
assert_contains 'db-backup --docker' "$MOCK_LOG"
assert_contains "db-restore-check --docker $CASE_ROOT/infra/state/backups/20260101T000000Z-0123456789ab.dump" "$MOCK_LOG"
check_line=$(grep -n '^db-restore-check' "$MOCK_LOG" | head -1 | cut -d: -f1)
migrate_line=$(grep -n 'force-recreate migrate' "$MOCK_LOG" | head -1 | cut -d: -f1)
(( check_line < migrate_line )) || fail "Migrations ran before the restore check"

for failing in MOCK_FAIL_BACKUP MOCK_FAIL_RESTORE_CHECK; do
  setup_case "abort_$failing"
  echo blue > "$CASE_ROOT/infra/state/.active-color"
  printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
  export "$failing=1"
  if run_deploy; then fail "$failing was accepted"; fi
  assert_not_contains 'force-recreate migrate' "$MOCK_LOG"
  assert_not_contains 'nginx -s reload' "$MOCK_LOG"
  [[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "$failing changed active color"
done
assert_contains 'Pre-deploy database backup:' "$CASE_ROOT/output.log"

setup_case health_failure
echo blue > "$CASE_ROOT/infra/state/.active-color"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_FAIL_HEALTH=1
if run_deploy; then fail "Unhealthy API was accepted"; fi
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Health failure changed active color"
assert_not_contains 'nginx -s reload' "$MOCK_LOG"

setup_case migration_failure
echo blue > "$CASE_ROOT/infra/state/.active-color"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_FAIL_MIGRATION=1
if run_deploy; then fail "Failed migration was accepted"; fi
assert_not_contains 'compose.prod.color.yml up -d --no-deps api app' "$MOCK_LOG"
assert_not_contains 'nginx -s reload' "$MOCK_LOG"
assert_not_contains 'docker stop -t 15 planner-blue' "$MOCK_LOG"

setup_case shared_failure
echo blue > "$CASE_ROOT/infra/state/.active-color"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_FAIL_SHARED=1
if run_deploy; then fail "Unhealthy shared Redis was accepted"; fi
assert_not_contains 'compose.prod.color.yml pull' "$MOCK_LOG"
assert_not_contains 'nginx -s reload' "$MOCK_LOG"

setup_case invalid_project_label
echo blue > "$CASE_ROOT/infra/state/.active-color"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_SHARED_PROJECT='not a project'
run_deploy || fail "Fallback shared project failed"
assert_contains 'docker compose --project-name planner -f compose.prod.yml up -d --no-recreate postgres redis' "$MOCK_LOG"

setup_case switch_failure
echo blue > "$CASE_ROOT/infra/state/.active-color"
echo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > "$CASE_ROOT/infra/state/.active-image"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_FAIL_PUBLIC=1
if run_deploy; then fail "Failed public verification was accepted"; fi
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Failed switch committed active color"
[[ $(<"$CASE_ROOT/infra/state/.active-image") == aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ]] || fail "Failed switch changed active image"
assert_contains 'planner-blue-app:80' "$CASE_ROOT/infra/config/router/00-upstreams.conf"
[[ $(grep -Fc 'nginx -s reload' "$MOCK_LOG") == 2 ]] || fail "Expected switch and rollback reloads"
assert_not_contains 'docker stop -t 15 planner-blue' "$MOCK_LOG"

setup_case stale_router
echo blue > "$CASE_ROOT/infra/state/.active-color"
printf 'upstream app_active { server planner-blue-app:80; }\n' > "$CASE_ROOT/infra/config/router/00-upstreams.conf"
export MOCK_STALE_COLOR=blue
if run_deploy; then fail "Router serving old color was accepted"; fi
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Stale router changed active color"
assert_not_contains 'docker stop -t 15 planner-blue' "$MOCK_LOG"

setup_case bootstrap_failure
export MOCK_LEGACY=1 MOCK_FAIL_PUBLIC=1
if run_deploy; then fail "Failed bootstrap was accepted"; fi
[[ ! -e "$CASE_ROOT/infra/state/.active-color" ]] || fail "Failed bootstrap committed active color"
assert_contains 'docker stop -t 15 planner-prod-app' "$MOCK_LOG"
assert_contains 'docker start planner-prod-app' "$MOCK_LOG"
assert_contains 'docker compose --project-name planner -f compose.prod.yml stop router' "$MOCK_LOG"

setup_case bootstrap_success
export MOCK_LEGACY=1
run_deploy || fail "Bootstrap failed"
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Bootstrap did not activate blue"
[[ ! -e "$CASE_ROOT/infra/state/.previous-image" ]] || fail "Bootstrap invented a previous image"
assert_contains 'docker stop -t 15 planner-prod-app' "$MOCK_LOG"
assert_contains 'docker rm planner-prod-api' "$MOCK_LOG"

setup_case fresh_host
export MOCK_REQUIRE_NETWORKS=1
run_deploy || fail "Fresh host could not start a color with its required networks"
assert_contains 'docker compose --project-name planner -f compose.prod.yml run --rm --no-deps -T network-init' "$MOCK_LOG"
network_init=$(grep -n 'run --rm --no-deps -T network-init' "$MOCK_LOG" | head -1 | cut -d: -f1)
api_start=$(grep -n 'up -d --no-deps api$' "$MOCK_LOG" | head -1 | cut -d: -f1)
(( network_init < api_start )) || fail "Networks were initialized after API startup"
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Fresh host did not activate blue"

setup_case missing_origin
if env -u CORS_ORIGIN -u PUBLIC_URL PATH="$TEMP_ROOT/bin:$PATH" bash "$CASE_ROOT/infra/scripts/deploy/blue-green-deploy.sh" \
  0123456789abcdef0123456789abcdef01234567 > "$CASE_ROOT/output.log" 2>&1; then
  fail "Deploy without a verification origin was accepted"
fi
assert_contains 'Set PUBLIC_URL or CORS_ORIGIN' "$CASE_ROOT/output.log"
[[ ! -s "$MOCK_LOG" ]] || fail "Deploy without a verification origin touched Docker"

setup_case upgraded
export MOCK_POSTGRES_IMAGE=postgres:18-alpine
run_deploy || fail "PG18 deployment failed"
assert_contains '-f compose.prod.yml up -d --no-recreate postgres redis' "$MOCK_LOG"
assert_not_contains 'compose.prod.pg16.yml' "$MOCK_LOG"

setup_case patched_database
export MOCK_POSTGRES_IMAGE=ghcr.io/thiagobraga/planner-postgres:18-alpine
run_deploy || fail "Patched PG18 image was rejected"
assert_contains '-f compose.prod.yml up -d --no-recreate postgres redis' "$MOCK_LOG"

setup_case patched_wrong_major
export MOCK_POSTGRES_IMAGE=ghcr.io/thiagobraga/planner-postgres:19-alpine
if run_deploy; then fail "Patched PG19 container was accepted"; fi
assert_contains 'disagrees with deploy state' "$CASE_ROOT/output.log"
assert_not_contains 'docker compose' "$MOCK_LOG"

setup_case legacy_database
export MOCK_POSTGRES_IMAGE=postgres:16-alpine
if run_deploy; then fail "PG16 container was accepted"; fi
assert_contains 'disagrees with deploy state' "$CASE_ROOT/output.log"
assert_not_contains 'docker compose' "$MOCK_LOG"

setup_case missing_database_with_pg18_data
export MOCK_TARGET_VOLUME=1
run_deploy || fail "Existing PG18 volume without a container was rejected"
assert_contains '-f compose.prod.yml up -d --no-recreate postgres redis' "$MOCK_LOG"

# The router still mounts the folder it was created with, before the config moved.
setup_old_mount() {
  setup_case "$1"
  mkdir -p "$CASE_ROOT/deploy"
  printf 'map $host $planner_active_color { default blue; }\n' > "$CASE_ROOT/deploy/00-upstreams.conf"
  echo "$CASE_ROOT/deploy" > "$CASE_ROOT/router-mount"
}
recreations() { grep -Fc -- '--force-recreate router' "$MOCK_LOG" || true; }

setup_old_mount old_mount
echo blue > "$CASE_ROOT/infra/state/.active-color"
cp "$CASE_ROOT/deploy/00-upstreams.conf" "$CASE_ROOT/infra/config/router/"
run_deploy || fail "Deploy with a router on the old folder failed: $(<"$CASE_ROOT/output.log")"
[[ $(recreations) == 1 ]] || fail "Router was not recreated once"
assert_not_contains 'nginx -s reload' "$MOCK_LOG"
config_check=$(grep -n 'router nginx -t' "$MOCK_LOG" | head -1 | cut -d: -f1)
recreated=$(grep -n -- '--force-recreate router' "$MOCK_LOG" | head -1 | cut -d: -f1)
(( config_check < recreated )) || fail "Router was recreated before its config was checked"
run_deploy || fail "Second deploy failed"
[[ $(recreations) == 1 ]] || fail "Second deploy recreated the router"
assert_contains 'nginx -s reload' "$MOCK_LOG"

setup_old_mount old_mount_failure
echo blue > "$CASE_ROOT/infra/state/.active-color"
cp "$CASE_ROOT/deploy/00-upstreams.conf" "$CASE_ROOT/infra/config/router/"
export MOCK_FAIL_PUBLIC=1
if run_deploy; then fail "Failed verification after a recreate was accepted"; fi
[[ $(recreations) == 1 ]] || fail "Rollback recreated a router that already had the new folder"
assert_contains 'nginx -s reload' "$MOCK_LOG"
assert_contains 'default blue;' "$CASE_ROOT/infra/config/router/00-upstreams.conf"

setup_old_mount old_mount_bad_config
echo blue > "$CASE_ROOT/infra/state/.active-color"
cp "$CASE_ROOT/deploy/00-upstreams.conf" "$CASE_ROOT/infra/config/router/"
export MOCK_FAIL_ROUTER_CONFIG=1
if run_deploy; then fail "Invalid router config was accepted"; fi
[[ $(recreations) == 0 ]] || fail "Router was replaced with an invalid config"

setup_old_mount recreate_does_not_start
echo blue > "$CASE_ROOT/infra/state/.active-color"
cp "$CASE_ROOT/deploy/00-upstreams.conf" "$CASE_ROOT/infra/config/router/"
export MOCK_FAIL_FIRST_RECREATE=1
if run_deploy; then fail "A router that did not start was accepted"; fi
[[ ! -e "$CASE_ROOT/router-stopped" ]] || fail "Rollback left the router stopped"
assert_not_contains 'Rollback public verification failed' "$CASE_ROOT/output.log"
assert_contains 'default blue;' "$CASE_ROOT/infra/config/router/00-upstreams.conf"

# Git moved 10-router.conf away from the folder that the running router mounts.
setup_old_mount restart_before_switch
echo blue > "$CASE_ROOT/infra/state/.active-color"
cp "$CASE_ROOT/deploy/00-upstreams.conf" "$CASE_ROOT/infra/config/router/"
export MOCK_FAIL_HEALTH=1
if run_deploy; then fail "Unhealthy API was accepted on the old folder"; fi
cmp -s "$CASE_ROOT/deploy/10-router.conf" "$CASE_ROOT/infra/config/router/10-router.conf" ||
  fail "The running router lost its server block for the next restart"

setup_old_mount old_lock
echo blue > "$CASE_ROOT/infra/state/.active-color"
exec 8>"$CASE_ROOT/deploy/.deploy.lock"
flock 8
if run_deploy; then fail "Deploy ran next to a script that holds the old lock"; fi
exec 8>&-
[[ ! -s $MOCK_LOG ]] || fail "A deploy blocked by the old lock touched Docker"

# State that deploys kept in deploy/ before it moved to infra/state/.
setup_legacy_state() {
  setup_old_mount "$1"
  mkdir -p "$CASE_ROOT/deploy/backups/postgres18"
  echo blue > "$CASE_ROOT/deploy/.active-color"
  echo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > "$CASE_ROOT/deploy/.active-image"
  echo bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb > "$CASE_ROOT/deploy/.previous-image"
  echo old > "$CASE_ROOT/deploy/backups/old.dump"
  echo nested > "$CASE_ROOT/deploy/backups/postgres18/manual.dump"
}

setup_legacy_state legacy_state
run_deploy || fail "Deploy with legacy state failed: $(<"$CASE_ROOT/output.log")"
[[ $(<"$CASE_ROOT/infra/state/.active-color") == green ]] || fail "Legacy active color was ignored"
[[ $(<"$CASE_ROOT/infra/state/.previous-image") == aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ]] || fail "Legacy active image was ignored"
[[ $(<"$CASE_ROOT/infra/state/backups/old.dump") == old ]] || fail "Legacy backup was not migrated"
[[ $(<"$CASE_ROOT/infra/state/backups/postgres18/manual.dump") == nested ]] || fail "Nested legacy backup was not migrated"
[[ $(recreations) == 1 ]] || fail "Router was not recreated once after the migration"
run_deploy || fail "Second deploy after the migration failed"
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Second deploy migrated the legacy state again"
[[ $(recreations) == 1 ]] || fail "Second deploy after the migration recreated the router"

setup_legacy_state legacy_state_failed_deploy
export MOCK_FAIL_HEALTH=1
if run_deploy; then fail "Unhealthy API was accepted after the migration"; fi
[[ $(<"$CASE_ROOT/infra/state/.active-color") == blue ]] || fail "Failed deploy lost the legacy color"
[[ $(<"$CASE_ROOT/infra/state/.previous-image") == bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb ]] || fail "Legacy previous image was not migrated"
assert_contains 'default blue;' "$CASE_ROOT/infra/config/router/00-upstreams.conf"
[[ -f "$CASE_ROOT/deploy/00-upstreams.conf" ]] || fail "The config of the running router was removed"
[[ $(recreations) == 0 ]] || fail "Router was recreated before the switch"

setup_legacy_state legacy_state_interrupted
mkdir -p "$CASE_ROOT/infra/state/backups"
echo cccccccccccccccccccccccccccccccccccccccc > "$CASE_ROOT/infra/state/.active-image"
echo new > "$CASE_ROOT/infra/state/backups/old.dump"
run_deploy || fail "Deploy after an interrupted migration failed: $(<"$CASE_ROOT/output.log")"
[[ $(<"$CASE_ROOT/infra/state/.previous-image") == cccccccccccccccccccccccccccccccccccccccc ]] || fail "Migration overwrote an image file"
[[ $(<"$CASE_ROOT/infra/state/backups/old.dump") == new ]] || fail "Migration overwrote a backup"
[[ $(<"$CASE_ROOT/infra/state/backups/postgres18/manual.dump") == nested ]] || fail "Interrupted migration was not completed"

setup_legacy_state legacy_state_unreadable
chmod 000 "$CASE_ROOT/deploy/backups/postgres18"
if run_deploy; then status=0; else status=1; fi
chmod 755 "$CASE_ROOT/deploy/backups/postgres18"
[[ $status == 1 ]] || fail "A deploy went on with half of the legacy state"
[[ ! -e "$CASE_ROOT/infra/state/.active-color" ]] || fail "An incomplete migration was marked as done"
[[ $(recreations) == 0 ]] || fail "An incomplete migration touched the router"

echo 'blue-green-deploy: 28 scenarios passed'
