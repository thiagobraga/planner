#!/usr/bin/env bash
# Proves that a package's own ESLint setup rejects the violations it exists to
# catch. Needs that package's node_modules. Usage: lint-gate.test.sh <api|app|site>
set -euo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
pkg=${1:?usage: lint-gate.test.sh <api|app|site>}
cd "$root/$pkg"

# Type-aware rules only see files inside the TypeScript project, so the probe
# has to live in src/.
probe=src/lintGateProbe.ts
[[ ! -e $probe ]] || { echo "Refusing to overwrite $pkg/$probe" >&2; exit 2; }
trap 'rm -f "$probe"' EXIT

lint_probe() {
  cat > "$probe"
  node_modules/.bin/eslint --max-warnings 0 --format json "$probe"
}

rejects() {
  local rule="$1" output
  if output=$(lint_probe); then
    echo "FAIL: $pkg lint accepted a $rule violation" >&2
    exit 1
  fi
  if ! grep -qF "\"ruleId\":\"$rule\"" <<< "$output"; then
    echo "FAIL: $pkg lint failed, but not on $rule: $output" >&2
    exit 1
  fi
}

lint_probe > /dev/null <<'TS' || { echo "FAIL: $pkg lint rejected clean code" >&2; exit 1; }
export async function save(write: () => Promise<void>): Promise<string> {
  await write();
  return "saved";
}
TS

rejects @typescript-eslint/no-floating-promises <<'TS'
export function save(write: () => Promise<void>): void {
  write();
}
TS

rejects @typescript-eslint/no-misused-promises <<'TS'
export function isSaved(check: () => Promise<boolean>): string {
  return check() ? "yes" : "no";
}
TS

rejects @typescript-eslint/no-unsafe-return <<'TS'
export function parse(text: string): string {
  return JSON.parse(text);
}
TS

rejects sonarjs/super-linear-regex <<'TS'
export function matches(text: string): boolean {
  return /\s+$/.test(text);
}
TS

rejects sonarjs/cognitive-complexity <<'TS'
export function count(rows: number[][]): number {
  let total = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell > 0) {
        if (cell > 10) {
          total += 2;
        } else if (cell > 5) {
          total += 1;
        }
      } else if (cell < -5) {
        if (cell < -10) {
          total -= 2;
        }
      }
    }
  }
  return total;
}
TS

rejects max-params <<'TS'
export function sum(a: number, b: number, c: number, d: number, e: number): number {
  return a + b + c + d + e;
}
TS

echo "All $pkg lint gate tests passed"
