import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  archiveCollection,
  createCollection,
  deleteCollection,
  describeCollectionDeletion,
  listCollections,
  updateCollection,
} from "../../services/collectionService.js";
import { listLabels } from "../../services/labelService.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { listStatuses } from "../../services/statusService.js";
import { confirmName, requireConfirm } from "../confirm.js";
import { resolveCollection, ToolInputError } from "../resolve.js";
import { runTool } from "../toolkit.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const EDIT = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const REMOVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } as const;

const collectionRef = z.string().min(1).describe("Collection name or id");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** Archived collections are hidden from names but still reachable by id. */
async function findCollection(userId: string, ref: string) {
  const collections = await listCollections(userId);
  const byId = collections.find((c) => c.id === ref);
  if (byId) return byId;
  const { id } = await resolveCollection(userId, ref);
  return collections.find((c) => c.id === id)!;
}

/** Sidebar order is per parent: renumber the siblings around the new place. */
async function placeAmongSiblings(userId: string, collectionId: string, position: number) {
  const owned = (await listCollections(userId)).filter((c) => c.userId === userId && !c.isArchived && !c.isInbox);
  const moving = owned.find((c) => c.id === collectionId)!;
  const siblings = owned.filter((c) => c.parentId === moving.parentId && c.id !== collectionId);
  siblings.splice(position, 0, moving);
  for (const [orderValue, sibling] of siblings.entries()) {
    if (sibling.orderValue !== orderValue) await updateCollection(sibling.id, userId, { orderValue });
  }
}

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
      description: "Create a collection, optionally inside an existing parent. Use list_collections first and pass parent ids when names are ambiguous. It starts with four statuses, the last one for completed tasks. View sets your personal presentation; kanban uses status columns and cards.",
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

  server.registerTool(
    "update_collection",
    {
      title: "Update collection",
      description: "Rename or recolor a collection, move it inside another one (parent: null makes it a root collection), or reorder it among its siblings.",
      inputSchema: {
        collection: collectionRef,
        name: z.string().trim().min(1).max(120).optional(),
        color: hexColor.optional(),
        parent: collectionRef.nullable().optional(),
        position: z.number().int().min(0).optional().describe("Zero-based place among its siblings"),
      },
      annotations: EDIT,
    },
    ({ collection, name, color, parent, position }) =>
      runTool(async () => {
        const target = await findCollection(ctx.userId, collection);
        if (name === undefined && color === undefined && parent === undefined && position === undefined) {
          throw new ToolInputError("Pass a name, color, parent or position.");
        }
        if (name !== undefined || color !== undefined || parent !== undefined) {
          const parentId = parent === undefined || parent === null ? parent : (await resolveCollection(ctx.userId, parent)).id;
          await updateCollection(target.id, ctx.userId, { name, color, parentId });
        }
        if (position !== undefined) await placeAmongSiblings(ctx.userId, target.id, position);
        return `Updated collection ${name ?? target.name} · id:${target.id}`;
      }),
  );

  server.registerTool(
    "archive_collection",
    {
      title: "Archive collection",
      description: "Hide a collection while keeping its tasks. Prefer this over delete_collection. Unarchiving is done in the app.",
      inputSchema: { collection: collectionRef },
      annotations: REMOVE,
    },
    ({ collection }) =>
      runTool(async () => {
        const target = await findCollection(ctx.userId, collection);
        await archiveCollection(target.id, ctx.userId);
        return `Archived collection ${target.name}. Its tasks are kept.`;
      }),
  );

  server.registerTool(
    "delete_collection",
    {
      title: "Delete collection",
      description: "Permanently delete a collection with its tasks, sections and subcollections.",
      inputSchema: { collection: collectionRef, confirm: confirmName },
      annotations: REMOVE,
    },
    ({ collection, confirm }) =>
      runTool(async () => {
        const target = await findCollection(ctx.userId, collection);
        const losses = await describeCollectionDeletion(target.id, ctx.userId);
        requireConfirm(losses.name, confirm, [
          [losses.subcollections, "subcollection"],
          [losses.tasks, "task"],
          [losses.sections, "section"],
          [losses.customFields, "custom field"],
          [losses.collaborators, "collaborator"],
        ]);
        await deleteCollection(target.id, ctx.userId);
        return `Deleted collection ${losses.name}.`;
      }),
  );
}
