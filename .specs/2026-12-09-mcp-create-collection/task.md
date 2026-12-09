# Tasks

1. [x] Service: `createCollection` accepts optional `view` (`api/src/services/collectionService.ts`)
   - [x] Validate `view` is `list` or `kanban`
   - [x] Write the view mode in the same transaction, capped at 200 saved modes
   - [x] Record `collection_created` activity with `title`
   - [x] Map unique violation 23505 to the duplicate-name `VALIDATION_ERROR`
   - [x] Reject the Inbox as a parent
2. [x] MCP tool `create_collection` (`api/src/mcp/tools/collections.ts`), write scope only
3. [x] Activity list verb `collection_created` (`TokenActivityList.tsx`, en and pt-BR locales)
4. [x] Tests
   - [x] MCP integration (`api/src/mcp/__tests__/collections.integration.test.ts`)
   - [x] Service integration (`api/src/services/__tests__/collectionCreate.integration.test.ts`)
