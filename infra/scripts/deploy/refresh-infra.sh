#!/usr/bin/env bash
# Moves production Redis, the router and PostgreSQL to the newest published images.
# Deploys never recreate these containers, so this is the only step that updates them.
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

for service in redis router postgres; do
  if ! docker inspect "planner-prod-$service" >/dev/null 2>&1; then
    echo "planner-prod-$service does not exist; run a deploy first" >&2
    exit 1
  fi
done
prod_require_postgres_major 18
shared_project=$(prod_shared_project planner-prod-postgres)

recreate() {
  prod_shared_compose "$shared_project" up -d --no-deps --force-recreate --timeout 60 "$1" &&
    wait_for_container_health "planner-prod-$1"
}

refresh() {
  local service=$1 image previous
  image=$(prod_shared_compose "$shared_project" config --images "$service")
  previous=$(docker inspect -f '{{.Image}}' "planner-prod-$service")
  if [[ $previous == "$(docker image inspect -f '{{.Id}}' "$image")" ]]; then
    echo "$service is already current"
    return 0
  fi
  echo "Refreshing $service"
  if recreate "$service"; then return 0; fi
  echo "$service failed on the new image; restoring $previous" >&2
  docker tag "$previous" "$image"
  recreate "$service" || echo "$service did not recover on the previous image" >&2
  return 1
}

prod_shared_compose "$shared_project" pull redis router postgres
backup_path=$(BACKUP_SHA=refresh bash infra/scripts/backup/db-backup.sh --docker)
bash infra/scripts/backup/db-restore-check.sh --docker "$backup_path"
echo "Database backup: $backup_path"

for service in redis router postgres; do
  refresh "$service"
done
echo "Infrastructure images are current"
