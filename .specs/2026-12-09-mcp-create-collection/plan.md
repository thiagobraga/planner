# MCP collection creation

Agents need to create a collection under an existing parent without using the browser.
Expose `create_collection` to write-scoped callers with a name, optional parent name or ID, optional color, and optional Kanban view.
Use the existing nesting, ownership, duplicate-name, activity, and sync rules.
Kanban is the caller's collection preference, not a shared collection setting.

## Acceptance

- Read-only callers cannot discover or call the tool.
- Created collections appear in `list_collections` with their parent and ID.
- Ambiguous, missing, foreign, and over-depth parents fail without creating a collection.
- Sibling duplicates fail. Identical names under different parents remain valid.
- Optional Kanban preferences, collection creation, and activity commit together.
- Tests run against isolated PostgreSQL and Redis.
- No production data, cloud infrastructure, or existing worktree changes.

## Relevant files

- `api/src/mcp/tools/collections.ts`
- `api/src/mcp/server.ts`
- `api/src/services/collectionService.ts`
- `api/src/types/collections.ts`
- `api/src/mcp/__tests__/collections.integration.test.ts`
