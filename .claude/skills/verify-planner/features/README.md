# Planner verification map

Maintained source for verifying user-facing behavior of Planner. Read this index, then the matching feature file.

## Baseline preconditions

- Stack for the checkout under test is up and `planner verify doctor` passes.
- `planner verify register` ran. The test user starts empty: only the Inbox collection and default state exist.
- Browser logged in as that user, `localStorage.planner_locale` set to `en`, viewport 1280x800 unless the recipe says otherwise.
- Never drive an account that this run did not create.

## Driving conventions

- Use `browser_snapshot` refs for the current page, but write recipes by role and accessible name.
- Keyboard shortcuts only work when focus is outside an editable field: `q` quick add, `/` search.
- A snapshot after every action is the proof of the state change. Pair it with a `planner verify sql` row.
- Each feature recipe ends with a screenshot at 1280 wide and one at 390 wide.

## Proof and skip reporting

- Record feature id, entry point, and file path of each artifact in the final report.
- Report an entry point you did not run as unverified, with the reason.
- Run console check (`error` level) last. Only the pre-login `401` on `/api/v1/auth/me` is allowed.

## Features

All four recipes were run on 2026-12-23.

- [Daily capture](./daily-capture.md): quick add from the Daily page, complete and reopen.
- [Collections board](./collections-board.md): collection page, board view, quick add inside a collection.
- [Habits](./habits.md): create a habit, week timeline, navigation.
- [Integrations and MCP](./integrations-mcp.md): mint an API token in Settings, use it as bearer on REST and `/mcp`, revoke it.
