#!/usr/bin/env bash

# Preserve the existing Compose project and PostgreSQL volume names.
prod_shared_project() {
  local project
  project=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$1" 2>/dev/null || true)
  if [[ $project =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
    printf '%s\n' "$project"
  else
    printf 'planner\n'
  fi
}

prod_shared_compose() {
  local project=$1
  shift
  PLANNER_POSTGRES_VOLUME="${project}_pgdata18" docker compose --project-name "$project" -f compose.prod.yml "$@"
}

# Accepts the upstream image and the patched one built from it. A missing container is fine.
prod_require_postgres_major() {
  local major=$1 image
  image=$(docker inspect -f '{{.Config.Image}}' planner-prod-postgres 2>/dev/null || true)
  case $image in
    '' | "postgres:$major-alpine" | "ghcr.io/thiagobraga/planner-postgres:$major-alpine") ;;
    *)
      echo "Postgres image $image disagrees with deploy state (expected major $major)" >&2
      return 1
      ;;
  esac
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
