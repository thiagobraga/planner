#!/usr/bin/env bash
# Moves the production router, Redis and PostgreSQL to the newest published images.
# Deploys do not update these containers, so this is the only step that does.
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$ROOT_DIR"
mkdir -p infra/state
exec 9>infra/state/.deploy.lock
flock -n 9 || { echo "A deployment is running" >&2; exit 1; }
if [[ ! -f infra/config/router/00-upstreams.conf ]]; then
  echo "The router has no active upstream config; run a deploy first" >&2
  exit 1
fi

# shellcheck source=infra/scripts/deploy/prod-postgres.sh
source infra/scripts/deploy/prod-postgres.sh

# The router goes first because the API is checked through it after every change.
services=(router redis postgres)
shared_project=$(prod_shared_project planner-prod-postgres)
for service in "${services[@]}"; do
  if ! docker inspect "planner-prod-$service" >/dev/null 2>&1; then
    echo "planner-prod-$service does not exist; run a deploy first" >&2
    exit 1
  fi
done
prod_require_postgres_major 18

recreate() {
  prod_shared_compose "$shared_project" up -d --no-deps --force-recreate --timeout 60 "$1" &&
    wait_for_container_health "planner-prod-$1" &&
    wait_for_health planner-prod-router http://127.0.0.1:80/api/v1/health
}

image_of() { prod_shared_compose "$shared_project" config --images "$1"; }

# "<image>-previous" exists only while a service is being changed, so finding one
# means that the change did not finish, even if this script was killed.
restore_unfinished() {
  local service image
  for service in "${services[@]}"; do
    image=$(image_of "$service")
    if ! docker image inspect -f '{{.Id}}' "$image-previous" >/dev/null 2>&1; then continue; fi
    echo "Restoring the previous $service image" >&2
    if ! { docker tag "$image-previous" "$image" && recreate "$service"; }; then
      echo "$service did not recover; its image is kept as $image-previous" >&2
      return 1
    fi
    docker rmi "$image-previous" >/dev/null
  done
}

on_exit() {
  local status=$?
  trap - EXIT
  trap '' HUP INT TERM
  if (( status != 0 )); then restore_unfinished || true; fi
  exit "$status"
}

refresh() {
  local service=$1 image current
  image=$(image_of "$service")
  current=$(docker inspect -f '{{.Image}}' "planner-prod-$service")
  if [[ $current == "$(docker image inspect -f '{{.Id}}' "$image")" &&
        $(docker inspect -f '{{.State.Health.Status}}' "planner-prod-$service") == healthy ]]; then
    echo "$service is already current"
    return 0
  fi
  echo "Refreshing $service"
  docker tag "$current" "$image-previous"
  if ! recreate "$service"; then
    echo "$service failed on the new image" >&2
    return 1
  fi
  docker rmi "$image-previous" >/dev/null
}

restore_unfinished
trap on_exit EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

prod_shared_compose "$shared_project" pull "${services[@]}"
backup_path=$(BACKUP_SHA=refresh bash infra/scripts/backup/db-backup.sh --docker)
bash infra/scripts/backup/db-restore-check.sh --docker "$backup_path"
echo "Database backup: $backup_path"

for service in "${services[@]}"; do
  refresh "$service"
done
echo "Infrastructure images are current"
