import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createCollection, listCollections } from "../../services/collectionService.js";
import { listLabels } from "../../services/labelService.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { listStatuses } from "../../services/statusService.js";
import { resolveCollection } from "../resolve.js";
import { runTool } from "../toolkit.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export function registerCollectionTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "list_collections",
    {
      title: "Collections",
      description: "The user's collections (projects) and ones shared with them, with ids. Call before filing a task somewhere specific.",
      annotations: READ_ONLY,
    },
    () =>
      runTool(async () => {
        const collections = (await listCollections(ctx.userId)).filter((c) => !c.isArchived);
        const names = new Map(collections.map((c) => [c.id, c.name]));
        return collections
          .map((c) => {
            const notes = [
              c.isInbox ? "inbox" : null,
              c.parentId && names.has(c.parentId) ? `inside ${names.get(c.parentId)}` : null,
              c.userId !== ctx.userId ? "shared with you" : null,
            ].filter(Boolean);
            return `- ${c.name}${notes.length ? ` (${notes.join(", ")})` : ""} · id:${c.id}`;
          })
          .join("\n");
      }),
  );

  server.registerTool(
    "list_statuses",
    {
      title: "Collection statuses",
      description: "List the existing task statuses in a collection, in board order.",
      inputSchema: { collection: z.string().describe("Collection name or id") },
      annotations: READ_ONLY,
    },
    ({ collection }) =>
      runTool(async () => {
        const { id } = await resolveCollection(ctx.userId, collection);
        const statuses = await listStatuses(id, ctx.userId);
        return statuses.length === 0 ? "No statuses." : statuses.map((status) => `- ${status.name} · id:${status.id}`).join("\n");
      }),
  );

  server.registerTool(
    "list_labels",
    {
      title: "Labels",
      description: "The user's labels with ids.",
      annotations: READ_ONLY,
    },
    () =>
      runTool(async () => {
        const labels = await listLabels(ctx.userId);
        return labels.length === 0 ? "No labels." : labels.map((l) => `- ${l.name} · id:${l.id}`).join("\n");
      }),
  );
}

export function registerCollectionWriteTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "create_collection",
    {
      title: "Create collection",
      description: "Create a collection, optionally inside an existing parent. Use list_collections first and pass parent ids when names are ambiguous. View sets your personal presentation; kanban uses status columns and cards.",
      inputSchema: {
        name: z.string().trim().min(1).max(120),
        parent: z.string().optional().describe("Parent collection name or id. Omit for a root collection."),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe("Hex color. Defaults to #c9483b."),
        view: z.enum(["list", "kanban"]).optional().describe("Your initial collection view. Omit to use the app default."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    ({ name, parent, color, view }) =>
      runTool(async () => {
        const parentId = parent === undefined ? undefined : (await resolveCollection(ctx.userId, parent)).id;
        const collection = await createCollection(ctx.userId, { name, color: color ?? "#c9483b", parentId, view });
        return `Created collection ${collection.name}${view ? ` (${view})` : ""} · id:${collection.id}`;
      }),
  );
}
