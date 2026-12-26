# Planner workflow

How an agent plans and tracks work through the Planner MCP. To connect an agent (token, MCP client config), see [MCP Server in the README](../README.md#mcp-server).

## Where to track

Find your collection with `list_collections` and `list_sections`. The owner's ids are in `CLAUDE.local.md` (not committed).

## 1. Find or create the card

Run `search` before creating anything. If the user gave a card, `get_task` it and read its document and comments. A new card is a parent task in the collection, in the section that fits (`Features`, `Bugs`, `chore`).

## 2. Write the plan

- **Document** (`save_task_document`, pass `base_revision` when updating): goal from the user's side (behavior, flows, intent), decisions, scope and what is out, relevant files, done when. Keep it short.
- **Checklist:** one subtask per step (`create_tasks_batch` with `parent`). The last subtask is always "Open the PR; once it is merged, clean up and complete this card".
- Show the plan to the user and wait for approval before coding.

## 3. Work the checklist

For each subtask, in order:

1. `claim_task`.
2. Do the work (TDD, small commits).
3. `add_comment` with evidence: commit hash, test or build result.
4. `complete_task` once verified.
5. `release_task` if you stop before it is done.

Keep the open-PR subtask last: add new subtasks above it.

When you open a PR, add its number to the main card: `update_task` with `fields: {"PR": {"add": "690"}}`. `add` keeps the numbers of earlier PRs; without it they are replaced. The field links to the PR. If the collection has no `PR` field, create it with `create_custom_field` (icon `pull-request`, link template `https://github.com/<owner>/<repo>/pull/{value}`).

## 4. Status

- `A fazer`: planned, not started.
- `Fazendo`: set when you claim the first subtask.
- `Concluído`: set on the main card once its PR is merged and the cleanup in `docs/worktrees.md` is done. Send the status in its own `update_task` call, with only the id and the status.

## 5. When things change

- Plan changed: update the document and add a comment saying why.
- Problem outside the scope: create a `Backlog` task for it instead of fixing it.
- Blocked: comment what blocks you and ask the user.
