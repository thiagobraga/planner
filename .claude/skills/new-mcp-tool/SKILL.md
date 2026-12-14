---
name: new-mcp-tool
description: Use when adding or changing a tool in the Planner MCP server (api/src/mcp/). Triggers: "add an MCP tool", exposing a feature to agents.
---

# MCP Tool Development

1. Read the closest tool in `api/src/mcp/tools/` and `api/src/mcp/server.ts`.
2. Write the failing test first in `api/src/mcp/__tests__/` (see `server.integration.test.ts`).
3. Register with `server.registerTool(name, { title, description, inputSchema, annotations }, handler)`; wrap the handler in `runTool`.
4. Call existing services. No SQL or business rules in the tool.
5. Read tools go in a `register*ReadTools` or view registration; write tools are registered only inside the `ctx.scopes.includes("write")` block of `server.ts`.
6. Set `readOnlyHint`, `destructiveHint` and `idempotentHint` honestly.
7. Accept names and natural dates through `resolve.ts`; return compact text with `format.ts`, ending lines in `id:<uuid>`.
8. Writes must publish events and record activity through the service, so they are attributed to the token.

Verify with `docker compose exec api npm exec vitest run src/mcp`.
