# Coding standards and enforcement

Which standards a tool checks, which are convention only, and how to add a check. Update this file when a check is added or removed. Hooks can be skipped, so CI is the authority.

## Checked automatically

| Standard | Check | Runs in |
| -------- | ----- | ------- |
| Lint (`@eslint/js` and `typescript-eslint` recommended, unused variables, React hooks rules in `app`) | `npm run lint` per package | pre-commit (packages you touched), pre-push, CI 2a Quality |
| No module or export that only tests use (`api`, `app`) | `npm run lint:dead-code` (knip, production mode), part of `npm run lint` | pre-commit, pre-push, CI |
| TypeScript strict | `npm run typecheck` (`api`, `site`), `tsc -b` inside the `app` build | pre-push build, CI |
| Test database at the checked-out schema, also after a merge | `api/src/test/globalSetup.ts` applies pending migrations | every `api` test run: single file, pre-push, CI |
| Tests and coverage | `npm test`, `npm run coverage` | pre-push, CI |
| Files under 420 lines (legacy files held by `infra/scripts/ci/line-limits-baseline.tsv`) | `infra/scripts/ci/check-line-limits.sh` | pre-push, CI |
| Identical `api` and `app` contracts | `infra/scripts/ci/check-contracts.sh` | pre-push, CI |
| Production edge headers | `infra/scripts/deploy/production-edge.test.sh` | CI |

Setup, once per clone: `bash .hooks/setup-hooks.sh`.

## Convention only

No tool checks these yet, so review has to:

- Zero lint warnings (`--max-warnings 0` is not set).
- Type-aware ESLint rules.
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

## Adding a check

1. Reuse an existing script or lint rule before writing a new one.
2. Run it from `.hooks/pre-push` and CI, from the same command.
3. Give a script a `.test.sh` next to it that proves a violation fails.
4. List it in the first table and remove it from the second.
