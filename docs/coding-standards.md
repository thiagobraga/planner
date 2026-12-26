# Coding standards and enforcement

Which standards a tool checks, which are convention only, and how to add a check. Update this file when a check is added or removed. Hooks can be skipped, so CI is the authority.

## Checked automatically

| Standard | Check | Runs in |
| -------- | ----- | ------- |
| Type-aware lint with zero warnings: `typescript-eslint` strict, complexity and size limits, selected SonarJS rules, React hooks rules in `app` and `site` | `npm run lint` per package | pre-commit (files you staged), pre-push, CI 2a Quality |
| The lint rules reject real violations | `infra/scripts/ci/lint-gate.test.sh <package>` | CI 2a Quality |
| No module or export that only tests use (`api`, `app`) | `npm run lint:dead-code` (knip, production mode), part of `npm run lint` | pre-push, CI |
| TypeScript strict in source, tests, E2E specs and `app` and `site` config files | `npm run typecheck` per package | pre-push, CI |
| The type check covers tests and E2E specs | `infra/scripts/ci/typecheck-gate.test.sh <package>` | CI 2a Quality |
| Test database at the checked-out schema, also after a merge | `api/src/test/globalSetup.ts` applies pending migrations | every `api` test run: single file, pre-push, CI |
| Tests and coverage | `npm test`, `npm run coverage` | pre-push, CI |
| Files under 420 lines (legacy files held by `infra/scripts/ci/line-limits-baseline.tsv`) | `infra/scripts/ci/check-line-limits.sh` | pre-push, CI |
| Identical `api` and `app` contracts | `infra/scripts/ci/check-contracts.sh` | pre-push, CI |
| Production edge headers | `infra/scripts/deploy/production-edge.test.sh` | CI |

Setup, once per clone: `bash .hooks/setup-hooks.sh`.

## Convention only

No tool checks these yet, so review has to:

- Strict lint rules in tests, which get the recommended set plus the promise rules. `app` E2E specs are not linted.
- A formatter (no Prettier config is committed).
- Import boundaries between layers and circular dependencies.
- Design tokens instead of raw colors, fonts and spacing.
- Every mutation records activity and publishes a sync event.
- The comment rules in `CLAUDE.md`.
- A verified PR with green CI is marked ready ("Finish the PR" in `CLAUDE.md`).
- No test that only proves a removed feature is gone.

## Dead code check

`knip.json` (`api`) and `knip.jsonc` (`app`) list the entry points. When it reports an export:

- Delete the export and its tests. This is almost always the answer.
- Test-only helper that must live with the code (a module state reset, a harness for a live function): tag it `@internal` with a reason. knip then also ignores what only that helper uses.
- Code whose first user is in another open PR: add it to `ignoreIssues` with the PR number.

## Lint baseline

Findings that existed when a rule was added are counted per file and rule in `eslint-suppressions.json` in `api` and `app`. Lint fails when a count goes up. It also fails when a count goes down, until you lower the baseline:

```bash
docker compose exec <svc> npm exec -- eslint src/ --prune-suppressions
```

Never raise a count to get a change through: fix the finding. Because only counts are compared, lint does not notice one finding replaced by another of the same rule in the same file.

After a merge conflict in the baseline, keep both sides, then prune.

## Adding a check

1. Reuse an existing script or lint rule before writing a new one.
2. Run it from `.hooks/pre-push` and CI, from the same command.
3. Give a script a `.test.sh` next to it that proves a violation fails.
4. List it in the first table and remove it from the second.
