# Planner workflow

How an agent plans and tracks work through the Planner MCP. Read it when `CLAUDE.md` sends you here: plan mode, or the user mentions a card or task. Connecting an agent to Planner (creating a token, configuring the MCP client) is not covered here.

## Owner setup

The owner tracks this project in Planner:

- Collection `bulletplanner.org`, id `5a0f4e37-e825-49b0-8844-30e0acbc9510`, inside the parent collection `dev`.
- Sections: `Features`, `Bugs`, `chore`.
- Statuses: `IDEAS`, `Backlog`, `A fazer`, `Fazendo`, `Concluído`.

Another user has different ids: call `list_collections` and `list_sections` to find yours.

## 1. Find or create the card

Run `search` before creating anything. If the user gave a card, `get_task` it and read its document and comments. A new card is a parent task in the collection, in the section that fits (`Features`, `Bugs`, `chore`).

## 2. Write the plan

- **Document** (`save_task_document`, pass `base_revision` when updating): goal from the user's side (behavior, flows, intent), decisions, scope and what is out, relevant files, done when. Keep it short.
- **Checklist:** one subtask per step (`create_tasks_batch` with `parent`). The last subtask is always "Open the PR and complete this task after verified completion".
- Show the plan to the user and wait for approval before coding.

## 3. Work the checklist

For each subtask, in order:

1. `claim_task`.
2. Do the work (TDD, small commits).
3. `add_comment` with evidence: commit hash, test or build result.
4. `complete_task` once verified.
5. `release_task` if you stop before it is done.

Move new subtasks above the open PR subtask so the open ones stay last.

## 4. Status

- `A fazer`: planned, not started.
- `Fazendo`: set when you claim the first subtask.
- `Concluído`: only after the work is verified and the PR is open. Send the status in its own `update_task` call, with only the id and the status.

## 5. When things change

- Plan changed: update the document and add a comment saying why.
- Problem outside the scope: create a `Backlog` task for it instead of fixing it.
- Blocked: comment what blocks you and ask the user.
