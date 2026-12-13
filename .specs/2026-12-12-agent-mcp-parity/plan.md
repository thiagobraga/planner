# Agent and MCP platform: full CRUD, bulk import and scale

Planner task: `fb5dc06f-fe49-40af-9666-13e73fe52d67`

## Goal

An agent with an API token or an OAuth grant can manage the same product data as a signed-in person, with the same rules.

## What the agent can do when this is done

- Create, edit, archive, reorder, move and delete habits and habit groups, and set or clear a day in a habit's history.
- Rename, recolor, reorder, move, promote, archive and delete collections.
- Reorder and postpone tasks, in addition to today's edit and move tools.
- Manage sections, labels and statuses.
- Import large text and specs in few calls, with small replies and paginated listings.

## Rules that do not change

- A read-only token cannot write through REST or MCP.
- An agent sees only what its user can see. Shared collections keep collaborator permissions.
- Every MCP write goes through the same service as the app, records activity with the acting token or grant, and reaches open tabs live.
- A delete tool names what else will be removed and never deletes more than it named.
- Account, API token, OAuth grant and admin operations stay session-only.

## Proposed decisions

These are defaults. Change any of them before the milestone that uses it.

| Question | Proposal | Why |
| --- | --- | --- |
| Habit schedules | Out of scope | Habits have no schedule field in the product |
| Edit habit history | One date at a time, as the app does | No bulk rewrite of streaks |
| Reminders, saved filters | After M5, only if asked | Not tasks, habits or collections |
| Preferences, saved colors | Not exposed | Screen settings, not product data |
| Invitations, collaborators | Not exposed | Grants access to other people |
| Delete a non-empty collection | Require the exact name in the call | The delete cascades to subcollections and tasks |

## Order of work

1. M1: capability matrix ([matrix.md](matrix.md)).
2. Prerequisite: activity records for habits, collections, labels and statuses.
3. M2: habits and habit groups.
4. M3: collections, sections, labels, statuses.
5. M4: remaining task actions.
6. M5: integration coverage and tool documentation.
7. M6-M14: bulk import and scale, one subtask at a time.

Each milestone is its own pull request.

## Relevant Files

- `api/src/mcp/server.ts`, `api/src/mcp/tools/*.ts`, `api/src/mcp/resolve.ts`, `api/src/mcp/format.ts`
- `api/src/services/habitService.ts`, `collectionService.ts`, `sectionService.ts`, `labelService.ts`, `statusService.ts`
- `api/src/services/mutationRunner.ts`, `activityService.ts`, `syncService.ts`
- `api/src/services/task/*.ts`
- `api/src/routes/__tests__/mcp.integration.test.ts`
- `README.md`
