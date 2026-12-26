import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CustomField } from "../../contracts/customField.js";
import {
  countFieldValues,
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from "../../services/customFieldService.js";
import { CUSTOM_FIELD_ICONS } from "../../services/customField/validate.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { confirmName, requireConfirm } from "../confirm.js";
import { resolveCollection, resolveCustomField, ToolInputError } from "../resolve.js";
import { collectionNameMap, runTool } from "../toolkit.js";

const fieldRef = z.string().min(1).describe("Custom field name or id");
const fieldCollection = z.string().min(1).optional().describe("Collection name or id the field belongs to, to tell apart fields with the same name");
const fieldName = z.string().trim().min(1).max(60);
const icon = z.enum(CUSTOM_FIELD_ICONS).optional();
const COLOR_HINT = "Tint of the field's chips: a hex, rgb(a) or hsl(a) color such as #7dbfb2";
const TEMPLATE_HINT = "http(s) address that values link to, with {value} after the host, e.g. https://github.com/acme/app/pull/{value}";

async function describeFields(ctx: McpAuthContext, fields: CustomField[]): Promise<string[]> {
  const collections = await collectionNameMap(ctx.userId);
  return fields.map((field) => [
    field.name,
    field.collectionId === null ? "personal" : `#${collections.get(field.collectionId)}`,
    `icon:${field.icon}`,
    ...(field.color === null ? [] : [`color:${field.color}`]),
    ...(field.linkTemplate === null ? [] : [field.linkTemplate]),
    `id:${field.id}`,
  ].join(" · "));
}

export function registerCustomFieldReadTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "list_custom_fields",
    {
      title: "Custom fields",
      description: "Custom fields a task can carry, with their scope, link template and ids. With a collection, only those its tasks are offered: its own and your personal ones.",
      inputSchema: { collection: z.string().min(1).optional().describe("Collection name or id") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ collection }) =>
      runTool(async () => {
        const collectionId = collection === undefined ? undefined : (await resolveCollection(ctx.userId, collection)).id;
        const lines = await describeFields(ctx, await listCustomFields(ctx.userId, collectionId));
        return lines.length === 0 ? "No custom fields." : lines.map((line) => `- ${line}`).join("\n");
      }),
  );
}

export function registerCustomFieldWriteTools(server: McpServer, ctx: McpAuthContext): void {
  const find = async (ref: string, collection: string | undefined) =>
    resolveCustomField(ctx.userId, ref, collection === undefined ? undefined : (await resolveCollection(ctx.userId, collection)).id);

  server.registerTool(
    "create_custom_field",
    {
      title: "Create custom field",
      description: "Add a custom field, such as PR or Branch, that tasks can carry a value for. With a collection it is shared by everyone in it; without one it is your personal field.",
      inputSchema: {
        name: fieldName,
        collection: z.string().min(1).optional().describe("Collection name or id. Omit for a personal field."),
        icon,
        color: z.string().optional().describe(COLOR_HINT),
        link_template: z.string().optional().describe(TEMPLATE_HINT),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) =>
      runTool(async () => {
        const collectionId = args.collection === undefined ? undefined : (await resolveCollection(ctx.userId, args.collection)).id;
        const field = await createCustomField(ctx.userId, { name: args.name, icon: args.icon, color: args.color, collectionId, linkTemplate: args.link_template });
        return `Created custom field ${(await describeFields(ctx, [field]))[0]}`;
      }),
  );

  server.registerTool(
    "update_custom_field",
    {
      title: "Update custom field",
      description: "Rename a custom field, or change its icon, color or link template. Every task that carries it follows.",
      inputSchema: {
        field: fieldRef,
        collection: fieldCollection,
        name: fieldName.optional(),
        icon,
        color: z.string().nullable().optional().describe(`${COLOR_HINT}. null removes it.`),
        link_template: z.string().nullable().optional().describe(`${TEMPLATE_HINT}. null removes it.`),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      runTool(async () => {
        if (args.name === undefined && args.icon === undefined && args.color === undefined && args.link_template === undefined) {
          throw new ToolInputError("Pass a name, icon, color or link_template.");
        }
        const { id } = await find(args.field, args.collection);
        const field = await updateCustomField(id, ctx.userId, { name: args.name, icon: args.icon, color: args.color, linkTemplate: args.link_template });
        return `Updated custom field ${(await describeFields(ctx, [field]))[0]}`;
      }),
  );

  server.registerTool(
    "delete_custom_field",
    {
      title: "Delete custom field",
      description: "Delete a custom field and its value on every task.",
      inputSchema: { field: fieldRef, collection: fieldCollection, confirm: confirmName },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      runTool(async () => {
        const field = await find(args.field, args.collection);
        requireConfirm(field.name, args.confirm, [[await countFieldValues(field.id, ctx.userId), "task value"]]);
        await deleteCustomField(field.id, ctx.userId);
        return `Deleted custom field ${field.name}.`;
      }),
  );
}
