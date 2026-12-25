#!/usr/bin/env bash
# Proves that a package's typecheck covers its tests, which the production build
# leaves out. Needs that package's node_modules.
# Usage: typecheck-gate.test.sh <api|app|site>
set -euo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
pkg=${1:?usage: typecheck-gate.test.sh <api|app|site>}
cd "$root/$pkg"

probes=(src/typecheckGateProbe.test.ts)
[[ ! -d e2e ]] || probes+=(e2e/typecheckGateProbe.spec.ts)

for probe in "${probes[@]}"; do
  [[ ! -e $probe ]] || { echo "Refusing to overwrite $pkg/$probe" >&2; exit 2; }
done
trap 'rm -f "${probes[@]}"' EXIT

for probe in "${probes[@]}"; do
  echo 'export const total: number = "three";' > "$probe"
done

if output=$(npm run --silent typecheck 2>&1); then
  echo "FAIL: $pkg typecheck accepted a type error in ${probes[*]}" >&2
  exit 1
fi

for probe in "${probes[@]}"; do
  if ! grep -qF "$probe(1,14): error TS2322" <<< "$output"; then
    echo "FAIL: $pkg typecheck did not report $probe: $output" >&2
    exit 1
  fi
done

if [[ $(grep -c 'error TS' <<< "$output") -ne ${#probes[@]} ]]; then
  echo "FAIL: $pkg typecheck rejected clean code: $output" >&2
  exit 1
fi

echo "All $pkg typecheck gate tests passed"
