Review the code changes in this session (or $ARGUMENTS if provided) against these project-specific criteria:

## Architecture Checks

- Mutations follow the flow in CLAUDE.md: REST → service → PostgreSQL → publish → Socket.IO
- Every mutation publishes: `tx.emit()` inside `runMutation`, otherwise `publishEvent()`; activity goes through `recordActivity()`
- Auth middleware (`api/src/middleware/auth.ts`) used on all protected routes - session cookie or token, always DB-checked; CSRF on cookie writes; token scopes enforced
- New routes registered in `api/src/routes/index.ts` under `/api/v1/`

## Frontend Checks

- State changes go through Zustand stores in `app/src/stores/` - not local state for shared data
- Optimistic updates use helpers from `app/src/stores/optimistic.ts` (applyOptimistic, revertOptimistic, upsertById, removeById, patchById)
- API calls use the Fetch wrapper at `app/src/api/client.ts` - not raw fetch
- Real-time updates handled in `app/src/hooks/useSync.ts` - not inline socket listeners

## Design System Checks (CLAUDE.md / DESIGN.md)

- Font: Lora serif only - no sans-serif anywhere
- Colors: warm cream/beige background, brick-red accent used sparingly (≤10% of screen)
- Elevation: flat - tint + 1px border only; no box-shadow on cards
- Vertical rhythm: 24px baseline

## Testing Checks

- New services have unit tests in `api/src/services/__tests__/`
- Always write unit tests and e2e tests if possible for each new feature or bugfix. The goal is to always keep app with high test coverage as possible.
- Edge cases covered by property-based tests (fast-check) where applicable - recurrence, filters, auth
- Frontend hooks/components tested in `app/src/hooks/__tests__/` or `app/src/components/__tests__/`

## Security Checks

- No secrets/tokens in logs or error messages
- Rate limiting in place for auth endpoints (10 attempts / 15 min via Redis)
- Sessions keep idle and absolute expiry; API and OAuth tokens stay revocable and hashed

Report findings as: `path:line: <severity>: <problem>. <fix>.`
Severities: BLOCKER, WARNING, NITPICK.
