# Capability matrix (M1)

Read from `main` at `d192164f`. REST routes are under `/api/v1`. Every route listed accepts API tokens, and a read-only token is refused on any non-GET. MCP write tools are registered only for write tokens.

Event means the mutation calls `publishEvent`. Activity means it calls `recordActivity`.

## Tasks

| Action | REST | MCP | Event | Activity |
| --- | --- | --- | --- | --- |
| Read one, search, filter, views | `GET /tasks/:id`, `/search`, `/views/*`, `/daily` | `get_task`, `search`, `filter_tasks`, `get_*` | - | - |
| Create | `POST /tasks` | `create_task`, `create_tasks_batch` | yes | yes |
| Edit fields | `PATCH /tasks/:id` | `update_task` | yes | check in M4 |
| Edit duration | `PATCH /tasks/:id` | **missing** | yes | check in M4 |
| Complete, reopen | `POST /tasks/:id/complete`, `/reopen` | `complete_task`, `reopen_task` | check in M4 | check in M4 |
| Move collection, section, parent | `PATCH /tasks/:id/move` | `move_task` | check in M4 | check in M4 |
| Position among siblings | `PATCH /tasks/:id/move`, `/reorder` | **missing** | check in M4 | check in M4 |
| Postpone recurring | `POST /tasks/:id/postpone` | **missing** | check in M4 | check in M4 |
| Reschedule many | `POST /tasks/reorganize` | `reschedule_tasks` | check in M4 | check in M4 |
| Delete | `DELETE /tasks/:id` | `delete_task` | yes | yes |

## Habits

Writable fields: habit `name`, `parentId`, `groupId`, `orderValue`; group `name`, `icon`, `orderValue`.

| Action | REST | MCP | Event | Activity |
| --- | --- | --- | --- | --- |
| List habits | `GET /habits` | `list_habits` | - | - |
| List groups | `GET /habit-groups` | **missing** as its own tool | - | - |
| Set or clear a day | `PUT /habits/:id/completions` | `log_habit` | yes | **no** |
| Create, edit, delete habit | `POST`, `PATCH`, `DELETE /habits` | **missing** | yes | **no** |
| Move habit | `PATCH /habits/:id/move` | **missing** | yes | **no** |
| Archive habit | `POST /habits/:id/archive` | **missing** | yes | **no** |
| Create, edit, delete, move, archive group | `/habit-groups` | **missing** | yes | **no** |

Deleting a habit deletes its child habits and their history. Deleting a group keeps its habits.

## Collections and their parts

| Action | REST | MCP | Event | Activity |
| --- | --- | --- | --- | --- |
| List | `GET /collections` | `list_collections` | - | - |
| Create | `POST /collections` | `create_collection` | yes | yes |
| Rename, color, reorder, reparent, promote | `PATCH /collections/:id` | **missing** | yes | **no** |
| Archive | `POST /collections/:id/archive` | **missing** | yes | **no** |
| Delete | `DELETE /collections/:id` | **missing** | yes | **no** |
| Sections: create, edit, delete | `/collections/:id/sections`, `/sections/:id` | **missing** | yes | yes |
| Labels: create, edit, delete | `/labels` | **missing** (list only) | yes | **no** |
| Statuses: create, edit, delete, completion status | `/collections/:id/statuses`, `/statuses/:id` | **missing** (list only) | yes | **no** |

Deleting a collection cascades to its subcollections, sections, statuses and tasks. The Inbox cannot be deleted.

## Other data

| Data | REST | MCP | Event | Activity |
| --- | --- | --- | --- | --- |
| Comments: list, add | `/tasks/:taskId/comments` | `list_task_comments`, `add_comment` | yes | yes |
| Comments: edit, delete | `/comments/:id` | **missing** | yes | yes |
| Reminders | `/reminders`, `/tasks/:taskId/reminders` | **missing** | **no** | **no** |
| Saved filters | `/filters` | **missing** | **no** | **no** |
| Documents | `/tasks/:taskId/document` | `get_task_document`, `save_task_document` | - | - |
| Imports | `/imports` | `import_markdown`, `undo_import` | - | - |
| Preferences, saved colors | `/preferences`, `/saved-colors` | not exposed | - | - |
| Collaboration | invitations, collaborators, assign | not exposed | - | - |

## What this changes in the plan

1. Habit, collection edit, label and status writes record no activity. Adding MCP tools on top would let an agent change or delete data with no trace of which token did it. Fix activity first.
2. Every habit, collection, section, label and status gap already has a REST route and a service. The work is MCP exposure, not new product logic.
3. The card mentions habit settings. There are none beyond name, parent, group and order.

## Not yet checked

- The rows marked "check in M4".
- Whether each service enforces collaborator permissions on shared collections.

## Recheck

```bash
grep -rnE 'router\.(get|post|put|patch|delete)\(' -A1 api/src/routes/*.ts
grep -rn -A1 'registerTool(' api/src/mcp/tools
```
