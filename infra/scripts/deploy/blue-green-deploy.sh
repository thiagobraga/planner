#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || ! $1 =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "Usage: $0 <40-character commit SHA>" >&2
  exit 2
fi

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
ROUTER_DIR="$ROOT_DIR/infra/config/router"
STATE_DIR="$ROOT_DIR/infra/state"
LEGACY_DIR="$ROOT_DIR/deploy"
UPSTREAM_FILE="$ROUTER_DIR/00-upstreams.conf"
STATE_FILE="$STATE_DIR/.active-color"
IMAGE_FILE="$STATE_DIR/.active-image"
PREVIOUS_IMAGE_FILE="$STATE_DIR/.previous-image"
PUBLIC_URL=${PUBLIC_URL:-${CORS_ORIGIN:-}}
if [[ -z $PUBLIC_URL ]]; then
  echo "Set PUBLIC_URL or CORS_ORIGIN to verify the deployed host" >&2
  exit 2
fi
PUBLIC_URL=${PUBLIC_URL%/}
export IMAGE_TAG=$1

mkdir -p "$STATE_DIR"
cd "$ROOT_DIR"
exec 9>"$STATE_DIR/.deploy.lock"
flock -n 9 || { echo "Another deployment is running" >&2; exit 1; }

# Hosts deployed before infra/ existed keep their state in deploy/, which the running
# router still mounts. Scripts from that time lock this file instead.
if [[ -f $LEGACY_DIR/.deploy.lock ]]; then
  exec 8<"$LEGACY_DIR/.deploy.lock"
  flock -n 8 || { echo "Another deployment is running" >&2; exit 1; }
fi
# Git moved this file out of deploy/. Without it, a router that restarts before the
# switch comes back with nothing to serve.
if [[ -f $LEGACY_DIR/00-upstreams.conf && ! -e $LEGACY_DIR/10-router.conf ]]; then
  cp "$ROUTER_DIR/10-router.conf" "$LEGACY_DIR/"
fi

# Copies, so the old folder stays as a way back. Never replaces a file in infra/, and
# .active-color goes last: until it exists, an interrupted migration starts again.
migrate_legacy_state() {
  [[ -f $LEGACY_DIR/.active-color && ! -f $STATE_FILE ]] || return 0
  echo "Copying the state in $LEGACY_DIR to $STATE_DIR"
  local file
  if [[ ! -e $ROUTER_DIR/00-upstreams.conf ]]; then
    cp -p "$LEGACY_DIR/00-upstreams.conf" "$ROUTER_DIR/"
  fi
  while IFS= read -r -d '' file; do
    [[ ! -e $STATE_DIR/$file ]] || continue
    mkdir -p "$(dirname "$STATE_DIR/$file")"
    cp -p "$LEGACY_DIR/$file" "$STATE_DIR/$file.tmp"
    mv "$STATE_DIR/$file.tmp" "$STATE_DIR/$file"
  done < <(
    cd "$LEGACY_DIR"
    for file in backups .active-image .previous-image .active-color; do
      [[ ! -e $file ]] || find -L "$file" -type f -print0
    done
  )
  if [[ ! -f $STATE_FILE ]]; then
    echo "The state in $LEGACY_DIR was not fully copied" >&2
    return 1
  fi
}
migrate_legacy_state

# shellcheck source=infra/scripts/deploy/prod-postgres.sh
source infra/scripts/deploy/prod-postgres.sh
shared_project=$(prod_shared_project planner-prod-postgres)
postgres_major=18
existing_image=$(docker inspect -f '{{.Config.Image}}' planner-prod-postgres 2>/dev/null || true)
if [[ -n $existing_image && $existing_image != "postgres:$postgres_major-alpine" ]]; then
  echo "Postgres image $existing_image disagrees with deploy state (expected major $postgres_major)" >&2
  exit 1
fi

shared_compose() {
  prod_shared_compose "$shared_project" "$@"
}

color_compose() {
  COLOR=$1 docker compose --project-name "planner-prod-$1" -f compose.prod.color.yml "${@:2}"
}

is_running() {
  [[ $(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null || true) == true ]]
}

write_upstreams() {
  local color=$1 tmp
  tmp=$(mktemp "$UPSTREAM_FILE.XXXXXX")
  {
    printf 'upstream app_active { server planner-%s-app:80; }\n' "$color"
    printf 'upstream api_active { server planner-%s-api:4000; }\n' "$color"
    # shellcheck disable=SC2016 # nginx variables, not shell
    printf 'map $host $planner_active_color { default %s; }\n' "$color"
  } > "$tmp"
  chmod 644 "$tmp"
  mv -f "$tmp" "$UPSTREAM_FILE"
}

write_state() {
  local file=$1 value=$2 tmp
  tmp=$(mktemp "$file.XXXXXX")
  printf '%s\n' "$value" > "$tmp"
  mv -f "$tmp" "$file"
}

# A reload needs a running router, and only sees the folder it was created with. Any
# other router is replaced. -ef also matches when either path goes through a symlink.
activate_upstreams() {
  local mounted
  mounted=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/nginx/conf.d"}}{{.Source}}{{end}}{{end}}' planner-prod-router 2>/dev/null || true)
  if is_running planner-prod-router && [[ $mounted -ef $ROUTER_DIR ]]; then
    docker exec planner-prod-router nginx -t &&
      docker exec planner-prod-router nginx -s reload
  else
    shared_compose run --rm --no-deps -T router nginx -t &&
      shared_compose up -d --no-deps --force-recreate router
  fi
}

wait_for_health() {
  local container=$1 url=$2
  for _ in $(seq 1 30); do
    if docker exec "$container" wget -qO- "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 5
  done
  echo "Health check failed: $container $url" >&2
  return 1
}

wait_for_container_health() {
  local container=$1
  for _ in $(seq 1 30); do
    if [[ $(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null || true) == healthy ]]; then
      return 0
    fi
    sleep 5
  done
  echo "Container did not become healthy: $container" >&2
  return 1
}

verify_public() {
  local color=$1 headers errors
  headers=$(mktemp)
  errors=$(mktemp)
  for _ in $(seq 1 10); do
    if curl --fail --silent --show-error --max-time 5 --dump-header "$headers" --output /dev/null "$PUBLIC_URL/" 2>"$errors" &&
       tr -d '\r' < "$headers" | grep -iqE "^X-Planner-Color:[[:space:]]*${color}[[:space:]]*$" &&
       curl --fail --silent --show-error --max-time 5 --dump-header "$headers" --output /dev/null "$PUBLIC_URL/api/v1/health" 2>"$errors" &&
       tr -d '\r' < "$headers" | grep -iqE "^X-Planner-Color:[[:space:]]*${color}[[:space:]]*$"; then
      rm -f "$headers" "$errors"
      return 0
    fi
    sleep 5
  done
  echo "Last curl error: $(<"$errors")" >&2
  echo "Last response headers: $(tr -d '\r' < "$headers" | head -5 | tr '\n' ' ')" >&2
  rm -f "$headers" "$errors"
  echo "Public verification failed: $PUBLIC_URL" >&2
  return 1
}

active=''
previous_image=''
previous_previous_image=''
if [[ -f $IMAGE_FILE ]]; then previous_image=$(<"$IMAGE_FILE"); fi
if [[ -f $PREVIOUS_IMAGE_FILE ]]; then previous_previous_image=$(<"$PREVIOUS_IMAGE_FILE"); fi
if [[ -f $STATE_FILE ]]; then
  active=$(<"$STATE_FILE")
  if [[ $active != blue && $active != green ]]; then
    echo "Invalid active color: $active" >&2
    exit 1
  fi
  if [[ ! -f $UPSTREAM_FILE ]]; then
    echo "Missing active upstream config: $UPSTREAM_FILE" >&2
    exit 1
  fi
fi

next=blue
if [[ $active == blue ]]; then next=green; fi
legacy=false
if [[ -z $active ]] && is_running planner-prod-app; then legacy=true; fi
legacy_stopped=false
switch_started=false
backup_path=''

rollback() {
  local status=$?
  trap - EXIT
  if (( status != 0 )); then
    echo "Deployment failed; restoring previous traffic" >&2
    if [[ -n $backup_path ]]; then
      echo "Pre-deploy database backup: $backup_path (restore with the 6. Rollback workflow, mode db-restore)" >&2
    fi
    if [[ $switch_started == true ]]; then
      if [[ -n $active ]]; then
        write_upstreams "$active"
        activate_upstreams || true
        verify_public "$active" || echo "Rollback public verification failed" >&2
      elif [[ $legacy_stopped == true ]]; then
        shared_compose stop router || true
        docker start planner-prod-app || true
      else
        shared_compose stop router || true
      fi
      if [[ -n $previous_image ]]; then
        write_state "$IMAGE_FILE" "$previous_image"
      else
        rm -f "$IMAGE_FILE"
      fi
      if [[ -n $previous_previous_image ]]; then
        write_state "$PREVIOUS_IMAGE_FILE" "$previous_previous_image"
      else
        rm -f "$PREVIOUS_IMAGE_FILE"
      fi
    fi
  fi
  exit "$status"
}
trap rollback EXIT

echo "Deploying $IMAGE_TAG to $next"
shared_compose run --rm --no-deps -T network-init
shared_compose up -d --no-recreate postgres redis
wait_for_container_health planner-prod-postgres
wait_for_container_health planner-prod-redis
color_compose "$next" pull api app
# A dump that does not restore is no backup: both must pass before migrations run.
backup_path=$(BACKUP_SHA=${IMAGE_TAG:0:12} bash infra/scripts/backup/db-backup.sh --docker)
bash infra/scripts/backup/db-restore-check.sh --docker "$backup_path"
color_compose "$next" up -d --no-deps --force-recreate migrate
migration_exit=$(timeout 180 docker wait "planner-$next-migrate")
if [[ $migration_exit != 0 ]]; then
  echo "Migration failed with exit code $migration_exit" >&2
  exit 1
fi

color_compose "$next" up -d --no-deps api
wait_for_health "planner-$next-api" http://127.0.0.1:4000/api/v1/health
color_compose "$next" up -d --no-deps app
wait_for_health "planner-$next-app" http://127.0.0.1:80/

switch_started=true
write_upstreams "$next"
if [[ $legacy == true ]]; then
  # The legacy app owns 8080, so the first router start has a brief gap.
  docker stop -t 15 planner-prod-app
  legacy_stopped=true
  shared_compose up -d --no-deps router
elif [[ -z $active ]]; then
  shared_compose up -d --no-deps router
else
  activate_upstreams
fi

verify_public "$next"
if [[ -n $previous_image ]]; then
  write_state "$PREVIOUS_IMAGE_FILE" "$previous_image"
else
  rm -f "$PREVIOUS_IMAGE_FILE"
fi
write_state "$IMAGE_FILE" "$IMAGE_TAG"
write_state "$STATE_FILE" "$next"
trap - EXIT

# Nginx's old workers keep in-flight requests while their connections drain.
# Give those requests time to finish before stopping the previous containers.
sleep "${DRAIN_SECONDS:-15}"

if [[ -n $active ]]; then
  for service in app api migrate; do
    if is_running "planner-$active-$service"; then
      docker stop -t 15 "planner-$active-$service"
    fi
    docker rm "planner-$active-$service" >/dev/null 2>&1 || true
  done
elif [[ $legacy == true ]]; then
  for service in app api migrate; do
    if is_running "planner-prod-$service"; then
      docker stop -t 15 "planner-prod-$service"
    fi
    docker rm "planner-prod-$service" >/dev/null 2>&1 || true
  done
fi

docker image prune -f >/dev/null
echo "Deployment complete: $next ($IMAGE_TAG)"
