# MCP tools

1. Read the closest tool in `api/src/mcp/tools/` and `api/src/mcp/server.ts`. Write the failing test first in `api/src/mcp/__tests__/`.
2. Register with `server.registerTool(...)`, wrapping the handler in `runTool`. Call existing services; no SQL or business rules in the tool.
3. Register write tools only inside the `ctx.scopes.includes("write")` block of `server.ts`. Set `readOnlyHint`, `destructiveHint` and `idempotentHint` honestly.
4. Resolve names and dates through `resolve.ts`; format output with `format.ts`, ending lines in `id:<uuid>`.
   Custom fields go through `resolveFieldChanges`: names ignore case, a collection's field wins over a personal one, and every value is checked before anything is written.
5. List every tool in `api/src/mcp/__tests__/authorization.integration.test.ts`. Deletes go through `confirm.ts`.
6. Writes publish events and record activity through the service, so they stay attributed to the token.

Verify: `docker compose exec api npm exec vitest run src/mcp`.
