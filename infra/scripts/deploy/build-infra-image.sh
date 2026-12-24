#!/usr/bin/env bash
# Builds the patched image behind one compose.prod.yml reference, such as
# ghcr.io/thiagobraga/planner-postgres:18-alpine, and proves that it starts.
set -euo pipefail

image=${1:-}
if [[ ! $image =~ /planner-([a-z]+):([0-9]+)-alpine$ ]]; then
  echo "Usage: $0 <registry>/<owner>/planner-<component>:<major>-alpine" >&2
  exit 2
fi
component=${BASH_REMATCH[1]}
major=${BASH_REMATCH[2]}
context="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)/.docker/$component"

run_args=()
case $component in
  nginx)
    # Same restrictions as the router in compose.prod.yml.
    run_args=(--read-only --tmpfs '/var/cache/nginx:uid=101,gid=101' --tmpfs '/var/run:uid=101,gid=101')
    probe=(wget -qO- http://127.0.0.1:80/)
    ;;
  postgres)
    run_args=(--env POSTGRES_PASSWORD=smoke-test)
    # TCP, because the entrypoint's temporary init server only listens on the socket.
    probe=(pg_isready -h 127.0.0.1 -U postgres)
    ;;
  redis) probe=(redis-cli ping) ;;
  *) echo "No patched image is defined for $component" >&2; exit 2 ;;
esac

# The published tag promises a major version, and PostgreSQL data does not survive a silent change.
if ! grep -Eq "^FROM $component:$major(\.[0-9]+)*-alpine$" "$context/Dockerfile"; then
  echo "$context/Dockerfile is not based on $component $major" >&2
  exit 1
fi

docker build --pull --no-cache --tag "$image" "$context"

container=$(docker run --detach "${run_args[@]}" "$image")
trap 'docker rm --force --volumes "$container" >/dev/null' EXIT
for _ in $(seq 1 30); do
  if docker exec "$container" "${probe[@]}" >/dev/null 2>&1; then
    echo "$image starts"
    exit 0
  fi
  sleep 1
done
docker logs "$container" >&2
echo "$image did not start" >&2
exit 1
