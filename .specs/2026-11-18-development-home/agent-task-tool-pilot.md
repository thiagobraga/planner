# Agent Task Tool pilot

Use Planner to track agent work in an existing project. Read the parent task, claim a Ready subtask, record progress and the PR in comments, and release the claim when work ends.

## Current workflow

- Task hierarchy uses `parent_task_id` and supports nesting up to depth 5. Keep task creation and moves on the existing service paths.
- `create_tasks_batch` creates up to 50 tasks in one transaction. Reuse the same `idempotency_key` to retry the same request. A changed request with that key conflicts.
- `claim_task` and `release_task` use the authenticated token or OAuth grant. Claims expire and grant no access.
- `get_task_document` returns the current revision. Supply that revision to `save_task_document` so a stale agent edit cannot replace a newer human edit.
- `add_comment` and `list_activity` expose the progress and its author. Use an existing collection rather than creating a collection for each session.

## Existing work

- **M3, S6:** Embedded subtasks and card previews shipped in [PR #494](https://github.com/thiagobraga/planner/pull/494).
- **M4, S7:** MCP document edits, comments, claims, and batch creation shipped in [PR #495](https://github.com/thiagobraga/planner/pull/495).
- **M4, S8:** Markdown import and undo shipped in [PR #499](https://github.com/thiagobraga/planner/pull/499). Document export shipped in [PR #502](https://github.com/thiagobraga/planner/pull/502).
- **M4, S9:** Track verification and cutover on the existing Pilot import and cutover task.

The Tasks section retains the November 3 proposal as a historical reference. Its checklist stays as text. Client plugins, automatic todo mirroring, and new credential scopes are outside this pilot.
