import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { BUILD_VERSION } from "../utils/buildInfo.js";
import type { McpAuthContext } from "../types/mcp.js";
import { registerViewTools } from "./tools/views.js";
import { registerCollectionTools, registerCollectionWriteTools } from "./tools/collections.js";
import { registerCustomFieldReadTools, registerCustomFieldWriteTools } from "./tools/customFields.js";
import { registerHabitReadTools, registerHabitWriteTools } from "./tools/habits.js";
import { registerTaskTools } from "./tools/tasks.js";
import { registerDocumentReadTools, registerDocumentWriteTools } from "./tools/documents.js";
import { registerImportTools } from "./tools/imports.js";
import { registerOrganizeReadTools, registerOrganizeWriteTools } from "./tools/organize.js";

const INSTRUCTIONS = [
  "Planner is the user's task manager (a bullet journal).",
  "Tasks live in collections (projects); the Inbox collection holds unsorted tasks. Collections may have sections. Tasks may carry labels, a priority (p1 highest, p4 none) and custom fields such as a PR number, a branch or a design link, shown as name:value.",
  "Dates are resolved by Planner in the user's own timezone, so pass phrases like \"tomorrow\" or \"next friday 3pm\" as-is instead of computing dates yourself.",
  "Every listing ends each line with id:<uuid>; pass that id to tools that act on a task.",
  "Use list_collections before filing a task into a specific collection.",
  "Collections, sections, statuses, labels, custom fields, habits and habit groups can be managed too. Deleting one needs confirm set to its exact name: ask the user first.",
  "Long listings say which offset to pass next. To import many spec folders use start_import_job, then get_import_job.",
  "Parent tasks may carry a revisioned rich document and subtasks: use get_task or get_task_document before save_task_document, claim_task before working on a subtask, add_comment to record evidence, and release_task when done.",
].join(" ");

/**
 * One server per request: tools are bound to the caller, and a read-only
 * token never even sees the write tools.
 */
export function buildMcpServer(ctx: McpAuthContext): McpServer {
  const server = new McpServer({ name: "planner", version: BUILD_VERSION }, { instructions: INSTRUCTIONS });

  registerViewTools(server, ctx);
  registerCollectionTools(server, ctx);
  registerHabitReadTools(server, ctx);
  registerDocumentReadTools(server, ctx);
  registerOrganizeReadTools(server, ctx);
  registerCustomFieldReadTools(server, ctx);

  if (ctx.scopes.includes("write")) {
    registerCollectionWriteTools(server, ctx);
    registerTaskTools(server, ctx);
    registerHabitWriteTools(server, ctx);
    registerDocumentWriteTools(server, ctx);
    registerImportTools(server, ctx);
    registerOrganizeWriteTools(server, ctx);
    registerCustomFieldWriteTools(server, ctx);
  }

  return server;
}
