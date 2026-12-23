#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
TEMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TEMP_ROOT"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

mkdir -p "$TEMP_ROOT/bin" "$TEMP_ROOT/infra/scripts/deploy" "$TEMP_ROOT/.docker"
cp "$SCRIPT_DIR/build-infra-image.sh" "$TEMP_ROOT/infra/scripts/deploy/"
cp -R "$SCRIPT_DIR/../../../.docker/"{nginx,postgres,redis} "$TEMP_ROOT/.docker/"
export MOCK_LOG="$TEMP_ROOT/commands.log"
cat > "$TEMP_ROOT/bin/docker" <<'MOCK'
#!/usr/bin/env bash
printf 'docker %s\n' "$*" >> "$MOCK_LOG"
case $1 in
  run) echo container-id ;;
  exec) [[ ${MOCK_UNHEALTHY:-0} != 1 ]] ;;
esac
MOCK
printf '#!/usr/bin/env bash\n' > "$TEMP_ROOT/bin/sleep"
chmod +x "$TEMP_ROOT/bin/"*

build() {
  : > "$MOCK_LOG"
  PATH="$TEMP_ROOT/bin:$PATH" bash "$TEMP_ROOT/infra/scripts/deploy/build-infra-image.sh" "$@" > "$TEMP_ROOT/output.log" 2>&1
}
built() { grep -Fq "docker build --pull --no-cache --tag $1 " "$MOCK_LOG"; }

for image in planner-nginx:1-alpine planner-postgres:18-alpine planner-redis:8-alpine; do
  build "ghcr.io/owner/$image" || fail "$image was rejected"
  built "ghcr.io/owner/$image" || fail "$image was not built"
  grep -Fq 'docker rm --force --volumes container-id' "$MOCK_LOG" || fail "$image left a container behind"
done

for image in postgres:18-alpine ghcr.io/owner/planner-unknown:1-alpine ghcr.io/owner/planner-postgres:latest ''; do
  if build "$image"; then fail "'$image' was accepted"; fi
  [[ ! -s $MOCK_LOG ]] || fail "'$image' touched Docker"
done

if build ghcr.io/owner/planner-postgres:19-alpine; then fail "A tag for another major version was accepted"; fi
grep -Fq 'is not based on postgres 19' "$TEMP_ROOT/output.log" || fail "Major mismatch was not explained"
[[ ! -s $MOCK_LOG ]] || fail "Major mismatch reached Docker"

if MOCK_UNHEALTHY=1 build ghcr.io/owner/planner-redis:8-alpine; then fail "An image that does not start was accepted"; fi

echo 'build-infra-image: 9 scenarios passed'
