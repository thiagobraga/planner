import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { countLabelTasks, createLabel, deleteLabel, updateLabel } from "../../services/labelService.js";
import { createSection, deleteSection, listSections, updateSection } from "../../services/sectionService.js";
import {
  countStatusTasks,
  createStatus,
  deleteStatus,
  setCollectionCompletionStatus,
  updateStatus,
} from "../../services/statusService.js";
import type { McpAuthContext } from "../../types/mcp.js";
import type { UpdateStatusInput } from "../../types/status.js";
import { confirmName, requireConfirm } from "../confirm.js";
import { resolveCollection, resolveLabel, resolveSection, resolveStatus, ToolInputError } from "../resolve.js";
import { runTool } from "../toolkit.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const ADD = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const EDIT = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const REMOVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } as const;

const collection = z.string().min(1).describe("Collection name or id");
const sectionRef = z.string().min(1).describe("Section name or id");
const statusRef = z.string().min(1).describe("Status name or id");
const labelRef = z.string().min(1).describe("Label name or id");
const sectionName = z.string().trim().min(1).max(120);
const statusName = z.string().trim().min(1).max(60);
const labelName = z.string().regex(/^[a-zA-Z0-9_]+$/, "Letters, digits and underscores only").max(60);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const position = z.number().int().min(0).optional().describe("Zero-based place in the list");

export function registerOrganizeReadTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "list_sections",
    {
      title: "Sections",
      description: "The sections of a collection, in order, with ids.",
      inputSchema: { collection },
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(async () => {
        const { id } = await resolveCollection(ctx.userId, args.collection);
        const sections = await listSections(id, ctx.userId);
        return sections.length === 0 ? "No sections." : sections.map((s) => `- ${s.name} · id:${s.id}`).join("\n");
      }),
  );
}

function registerSectionWriteTools(server: McpServer, ctx: McpAuthContext): void {
  const find = async (collectionRef: string, ref: string) =>
    resolveSection(ctx.userId, (await resolveCollection(ctx.userId, collectionRef)).id, ref);

  server.registerTool(
    "create_section",
    { title: "Create section", description: "Add a section at the end of a collection.", inputSchema: { collection, name: sectionName }, annotations: ADD },
    (args) =>
      runTool(async () => {
        const { id } = await resolveCollection(ctx.userId, args.collection);
        const section = await createSection(id, ctx.userId, { name: args.name });
        return `Created section ${section.name} · id:${section.id}`;
      }),
  );

  server.registerTool(
    "update_section",
    {
      title: "Update section",
      description: "Rename or reorder a section.",
      inputSchema: { collection, section: sectionRef, name: sectionName.optional(), position },
      annotations: EDIT,
    },
    (args) =>
      runTool(async () => {
        if (args.name === undefined && args.position === undefined) throw new ToolInputError("Pass a name or position.");
        const ref = await find(args.collection, args.section);
        const section = await updateSection(ref.id, ctx.userId, { name: args.name, position: args.position });
        return `Updated section ${section.name} · id:${section.id}`;
      }),
  );

  server.registerTool(
    "delete_section",
    {
      title: "Delete section",
      description: "Delete a section. Its tasks stay in the collection without a section.",
      inputSchema: { collection, section: sectionRef },
      annotations: REMOVE,
    },
    (args) =>
      runTool(async () => {
        const ref = await find(args.collection, args.section);
        await deleteSection(ref.id, ctx.userId);
        return `Deleted section ${ref.name}. Its tasks are now without a section.`;
      }),
  );
}

function registerLabelWriteTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "create_label",
    { title: "Create label", description: "Add a label.", inputSchema: { name: labelName, color: color.optional() }, annotations: ADD },
    (args) =>
      runTool(async () => {
        const label = await createLabel(ctx.userId, { name: args.name, color: args.color ?? "#adb9c1" });
        return `Created label ${label.name} · id:${label.id}`;
      }),
  );

  server.registerTool(
    "update_label",
    {
      title: "Update label",
      description: "Rename or recolor a label.",
      inputSchema: { label: labelRef, name: labelName.optional(), color: color.optional() },
      annotations: EDIT,
    },
    (args) =>
      runTool(async () => {
        if (args.name === undefined && args.color === undefined) throw new ToolInputError("Pass a name or color.");
        const ref = await resolveLabel(ctx.userId, args.label);
        const label = await updateLabel(ref.id, ctx.userId, { name: args.name, color: args.color });
        return `Updated label ${label.name} · id:${label.id}`;
      }),
  );

  server.registerTool(
    "delete_label",
    {
      title: "Delete label",
      description: "Delete a label and take it off every task.",
      inputSchema: { label: labelRef, confirm: confirmName },
      annotations: REMOVE,
    },
    (args) =>
      runTool(async () => {
        const ref = await resolveLabel(ctx.userId, args.label);
        requireConfirm(ref.name, args.confirm, [[await countLabelTasks(ref.id, ctx.userId), "task label"]]);
        await deleteLabel(ref.id, ctx.userId);
        return `Deleted label ${ref.name}.`;
      }),
  );
}

function registerStatusWriteTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "create_status",
    {
      title: "Create status",
      description: "Add a task status (board column) at the end of a collection. Every collection starts with four, so check list_statuses first.",
      inputSchema: { collection, name: statusName, color: color.optional() },
      annotations: ADD,
    },
    (args) =>
      runTool(async () => {
        const { id } = await resolveCollection(ctx.userId, args.collection);
        const status = await createStatus(id, ctx.userId, { name: args.name, color: args.color });
        return `Created status ${status.name} · id:${status.id}`;
      }),
  );

  server.registerTool(
    "update_status",
    {
      title: "Update status",
      description: "Rename, recolor or reorder a status, make it the completion status, or set where its Next, Accept and Reject actions send a task.",
      inputSchema: {
        collection,
        status: statusRef,
        name: statusName.optional(),
        color: color.optional(),
        position,
        completion: z.literal(true).optional().describe("Make this the completion status"),
        next: statusRef.nullable().optional().describe("Destination of Next; null turns Next off"),
        accept: statusRef.nullable().optional(),
        reject: statusRef.nullable().optional(),
      },
      annotations: EDIT,
    },
    (args) =>
      runTool(async () => {
        const { id: collectionId } = await resolveCollection(ctx.userId, args.collection);
        const ref = await resolveStatus(ctx.userId, collectionId, args.status);
        const destination = async (value: string | null) =>
          value === null ? null : (await resolveStatus(ctx.userId, collectionId, value)).id;
        const input: UpdateStatusInput = { name: args.name, color: args.color, position: args.position };
        if (args.next !== undefined) {
          input.nextStatusId = await destination(args.next);
          input.nextStatusMode = args.next === null ? "disabled" : "custom";
        }
        if (args.accept !== undefined) input.acceptStatusId = await destination(args.accept);
        if (args.reject !== undefined) input.rejectStatusId = await destination(args.reject);

        const edits = Object.values(input).some((value) => value !== undefined);
        if (!edits && !args.completion) throw new ToolInputError("Pass something to change.");
        if (edits) await updateStatus(ref.id, ctx.userId, input);
        if (args.completion) await setCollectionCompletionStatus(collectionId, ctx.userId, ref.id);
        return `Updated status ${args.name ?? ref.name} · id:${ref.id}`;
      }),
  );

  server.registerTool(
    "delete_status",
    {
      title: "Delete status",
      description: "Delete a status. Give move_tasks_to to keep its tasks on the board; it is required for the completion status.",
      inputSchema: { collection, status: statusRef, move_tasks_to: statusRef.optional(), confirm: confirmName },
      annotations: REMOVE,
    },
    (args) =>
      runTool(async () => {
        const { id: collectionId } = await resolveCollection(ctx.userId, args.collection);
        const ref = await resolveStatus(ctx.userId, collectionId, args.status);
        const target = args.move_tasks_to ? await resolveStatus(ctx.userId, collectionId, args.move_tasks_to) : undefined;
        if (!target) requireConfirm(ref.name, args.confirm, [[await countStatusTasks(ref.id, ctx.userId), "task status"]]);
        await deleteStatus(ref.id, ctx.userId, { reassignToStatusId: target?.id });
        return `Deleted status ${ref.name}.${target ? ` Its tasks moved to ${target.name}.` : ""}`;
      }),
  );
}

export function registerOrganizeWriteTools(server: McpServer, ctx: McpAuthContext): void {
  registerSectionWriteTools(server, ctx);
  registerLabelWriteTools(server, ctx);
  registerStatusWriteTools(server, ctx);
}
