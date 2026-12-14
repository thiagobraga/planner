Run tests for: $ARGUMENTS

Interpret $ARGUMENTS as:

- empty → run all tests
- `api` → API tests only
- `app` → frontend tests only
- `property` → property-based tests only (`*.property.test.ts`)
- `integration` → integration/sync tests only
- `e2e` → Playwright tests (`app/e2e/specs/`), optionally filtered by a following string
- any other string → find and run matching test file(s)

## Commands

**All tests:**

```bash
docker compose exec api npm test && docker compose exec app npm test
```

**API only:**

```bash
docker compose exec api npm test
```

**App only:**

```bash
docker compose exec app npm test
```

**Single file - find then run:**

```bash
find api/src app/src -name "*$ARGUMENTS*.test.ts" -not -path "*/node_modules/*"
# then run the matched path, e.g.:
docker compose exec api npm exec vitest run src/services/__tests__/taskService.test.ts
docker compose exec app npm exec vitest run src/hooks/__tests__/useSync.test.ts
```

**Property tests only:**

```bash
find api/src app/src -name "*.property.test.ts"
docker compose exec api npm exec vitest run property
```

**Integration/sync tests only:**

```bash
docker compose exec api npm exec vitest run integration sync
```

**E2E:**

```bash
docker compose exec app npm run test:e2e
docker compose exec app npm run test:e2e -- e2e/specs/changelog.spec.ts
```

## Test file locations

- API unit tests: `api/src/services/__tests__/*.test.ts`
- API property tests: `api/src/services/__tests__/*.property.test.ts`
- API sync tests: `api/src/services/__tests__/*.sync.test.ts`
- Frontend hook tests: `app/src/hooks/__tests__/*.test.ts`
- Frontend component tests: `app/src/components/__tests__/*.test.ts`
- Frontend store tests: `app/src/stores/__tests__/*.test.ts`
- Frontend util tests: `app/src/utils/__tests__/*.test.ts`
- Frontend page tests: `app/src/pages/__tests__/*.test.ts`
- Frontend integration tests: `app/src/hooks/__tests__/*.integration.test.ts`

## After running

Report:

- Total: N passed, M failed, K skipped
- Failures: test name + assertion error quoted exactly + file:line
- Suggest fix for each failure if cause is clear
