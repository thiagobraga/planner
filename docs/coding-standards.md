# Coding standards and enforcement

Which standards a tool checks, which are convention only, and how to add a check. Update this file when a check is added or removed. Hooks can be skipped, so CI is the authority.

## Checked automatically

| Standard | Check | Runs in |
| -------- | ----- | ------- |
| Type-aware lint with zero warnings: `typescript-eslint` strict, complexity and size limits, selected SonarJS rules, React hooks rules in `app` and `site` | `npm run lint` per package | pre-commit (files you staged), pre-push, CI 2a Quality |
| The lint rules reject real violations | `infra/scripts/ci/lint-gate.test.sh <package>` | CI 2a Quality |
| TypeScript strict | `npm run typecheck` (`api`, `site`), `tsc -b` inside the `app` build | pre-push build, CI |
| Tests and coverage | `npm test`, `npm run coverage` | pre-push, CI |
| Files under 420 lines (legacy files held by `infra/scripts/ci/line-limits-baseline.tsv`) | `infra/scripts/ci/check-line-limits.sh` | pre-push, CI |
| Identical `api` and `app` contracts | `infra/scripts/ci/check-contracts.sh` | pre-push, CI |
| Production edge headers | `infra/scripts/deploy/production-edge.test.sh` | CI |

Setup, once per clone: `bash .hooks/setup-hooks.sh`.

## Convention only

No tool checks these yet, so review has to:

- Strict lint rules in tests, which get the recommended set plus, in `api` and `site`, the promise rules. `app` tests are outside its TypeScript project, so no type-aware rule covers them.
- A formatter (no Prettier config is committed).
- Import boundaries between layers and circular dependencies.
- Design tokens instead of raw colors, fonts and spacing.
- Every mutation records activity and publishes a sync event.
- The comment rules in `CLAUDE.md`.
- A verified PR with green CI is marked ready ("Finish the PR" in `CLAUDE.md`).

## Lint baseline

Findings that existed when a rule was added are counted per file and rule in `eslint-suppressions.json` in `api` and `app`. Lint fails when a count goes up. It also fails when a count goes down, until you lower the baseline:

```bash
docker compose exec <svc> npm run lint -- --prune-suppressions
```

Never raise a count to get a change through: fix the finding. Because only counts are compared, lint does not notice one finding replaced by another of the same rule in the same file.

After a merge conflict in the baseline, keep both sides, then prune.

## Adding a check

1. Reuse an existing script or lint rule before writing a new one.
2. Run it from `.hooks/pre-push` and CI, from the same command.
3. Give a script a `.test.sh` next to it that proves a violation fails.
4. List it in the first table and remove it from the second.
