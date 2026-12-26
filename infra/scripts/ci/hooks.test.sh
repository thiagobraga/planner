#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=../../../.hooks/_lib.sh
source "$SCRIPT_DIR/../../../.hooks/_lib.sh"

expect_packages() {
  local want="$1" files="$2" got
  got=$(packages_touched_by "$files")
  if [[ "$got" != "$want" ]]; then
    printf 'FAIL: files=%s expected=%s actual=%s\n' "$files" "$want" "$got" >&2
    exit 1
  fi
}

expect_packages site 'site/src/App.tsx'
expect_packages app 'app/src/components/TaskItem.tsx'
expect_packages $'api\napp\nsite' $'api/src/index.ts\napp/src/styles/theme.css\nsite/src/App.tsx'
expect_packages '' 'README.md'

# The site also builds from theme.css and whatever it imports, so both routes must send those files to it.
REPO_DIR="$SCRIPT_DIR/../../.."
ci_site_paths=$(sed -nE "s/.*site=\\$\(flag '([^']+)'\).*/\1/p" "$REPO_DIR/.github/workflows/ci.yml")
[[ -n "$ci_site_paths" ]] || { echo 'FAIL: no site path filter found in ci.yml' >&2; exit 1; }
shared=$(sed -nE 's#^@import "\./([^"]+)".*#app/src/styles/\1#p' "$REPO_DIR/app/src/styles/theme.css")
[[ -n "$shared" ]] || { echo 'FAIL: theme.css imports nothing, drop this check' >&2; exit 1; }
for file in app/src/styles/theme.css $shared; do
  expect_packages $'app\nsite' "$file"
  if ! grep -Eq "$ci_site_paths" <<< "$file"; then
    printf 'FAIL: ci.yml does not run the site checks for %s\n' "$file" >&2
    exit 1
  fi
done
expect_packages app 'app/src/styles/boards.css'

expect_sources() {
  local want="$1" pkg="$2" files="$3" got
  got=$(lintable_files "$pkg" "$files")
  if [[ "$got" != "$want" ]]; then
    printf 'FAIL: package=%s files=%s expected=%s actual=%s\n' "$pkg" "$files" "$want" "$got" >&2
    exit 1
  fi
}

expect_sources $'src/a.ts\nsrc/b/C.tsx' app $'app/src/a.ts\napp/src/b/C.tsx\napi/src/d.ts'
expect_sources 'e2e/landing.spec.ts' site 'site/e2e/landing.spec.ts'
expect_sources '' app $'app/e2e/x.spec.ts\napp/src/index.css\napp/package.json\napp/vite.config.ts'
printf 'All hook package routing tests passed\n'
