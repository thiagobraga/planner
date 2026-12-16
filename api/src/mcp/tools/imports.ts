import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { withActor } from "../../middleware/requestContext.js";
import { getImportJob, startImportJob } from "../../services/import/importJobs.js";
import { applyImportCards, previewMarkdownImport, undoMarkdownImport } from "../../services/import/importService.js";
import { getAccessibleTask } from "../../services/task/access.js";
import { formatTask } from "../../services/task/format.js";
import type { McpAuthContext, McpImportItem } from "../../types/mcp.js";
import { plural } from "../confirm.js";
import { assertUuid, resolveCollection, resolveDue, resolveSection, resolveStatus, ToolInputError } from "../resolve.js";
import { describeTask } from "../taskOps.js";
import { getUserTimezone, runTool } from "../toolkit.js";

const MAX_JOB_ITEMS = 100;

const itemShape = {
  source_path: z.string().describe("Source identity, e.g. .specs/2026-11-15-guest-mode"),
  title: z.string().describe("Title of the parent task"),
  plan: z.string().describe("plan.md text"),
  task: z.string().optional().describe("task.md text, if any"),
  parent_task_id: z.string().optional().describe("Optional parent task id in that collection"),
  due: z.string().optional().describe("Due date of the card: natural language or YYYY-MM-DD"),
  section: z.string().optional().describe("Section name or id for the card and its subtasks"),
  status: z.string().optional().describe("Status name or id for the card; a completion status completes it"),
  completed: z.boolean().optional().describe("Check off the card and all its subtasks"),
};

/** Turns names and phrases into the ids and dates the import service takes. */
async function importBody(ctx: McpAuthContext, collection: string, item: McpImportItem) {
  const { id: collectionId } = await resolveCollection(ctx.userId, collection);
  if (item.parent_task_id) assertUuid(item.parent_task_id, "parent task id");
  const due = item.due ? resolveDue(item.due, await getUserTimezone(ctx.userId), ctx.now()) : undefined;
  if (due?.recurrenceRule) throw new ToolInputError("An import takes a single due date, not a repeating one.");
  return {
    sourcePath: item.source_path,
    title: item.title,
    plan: item.plan,
    task: item.task ?? null,
    collectionId,
    parentTaskId: item.parent_task_id ?? null,
    checklists: item.checklists,
    dueDate: due?.dueDate,
    dueTime: due?.dueTime ?? undefined,
    sectionId: item.section ? (await resolveSection(ctx.userId, collectionId, item.section)).id : undefined,
    statusId: item.status ? (await resolveStatus(ctx.userId, collectionId, item.status)).id : undefined,
    completed: item.completed,
  };
}

export function registerImportTools(server: McpServer, ctx: McpAuthContext): void {
  const checklists = z.enum(["tasks", "text"]).optional().describe("tasks (default) makes subtasks; text keeps checklists as prose");

  server.registerTool(
    "import_markdown",
    {
      title: "Import a Markdown plan",
      description:
        "Turn one spec folder into one parent task: plan.md becomes its rich description, task.md is kept under its own heading, and checklist items ([ ], [x], [~]) become real subtasks embedded where they were. More than 200 subtasks are split across numbered cards. Set due, section, status or completed here instead of editing afterwards. Run with dry_run true first and show the counts and warnings. Retrying the same source returns the earlier import; a changed source must be undone first.",
      inputSchema: {
        ...itemShape,
        collection: z.string().describe("Destination collection name or id"),
        checklists,
        dry_run: z.boolean().optional().describe("Preview only; nothing is written"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      runTool(() =>
        withActor(ctx.actor, async () => {
          const body = await importBody(ctx, args.collection, args);
          if (args.dry_run) {
            const p = await previewMarkdownImport(ctx.userId, body, { split: true });
            return [
              `Dry run for ${p.sourcePath} into ${args.collection}: ${plural(p.cards, "card")}, ${p.subtasks} subtasks (${p.completed} done, ${p.inProgress} in progress), ${plural(p.documents, "document")}.`,
              p.existingManifestId ? `Already imported as manifest:${p.existingManifestId}; applying returns it.` : "Not imported yet.",
              ...p.warnings.map((w) => `Warning: ${w}`),
            ].join("\n");
          }
          const lines: string[] = [];
          const results = await applyImportCards(ctx.userId, body, { split: true });
          for (const r of results) {
            const card = formatTask(await getAccessibleTask(r.rootTaskId, ctx.userId));
            lines.push(
              `${r.deduplicated ? "Already imported" : "Imported"}: parent id:${r.rootTaskId}, ${r.taskIds.length - 1} subtasks, manifest:${r.manifestId}`,
              await describeTask(ctx, card),
            );
          }
          return [...lines, ...results[0]!.warnings.map((w) => `Warning: ${w}`)].join("\n");
        }),
      ),
  );

  server.registerTool(
    "start_import_job",
    {
      title: "Import many Markdown plans",
      description: `Import up to ${MAX_JOB_ITEMS} spec folders in one call, in the background. Returns a job id at once; read it with get_import_job. Items follow import_markdown rules, succeed or fail one by one, and are safe to send again.`,
      inputSchema: {
        collection: z.string().describe("Destination collection for items that do not name their own"),
        items: z.array(z.object({ ...itemShape, collection: z.string().optional() })).min(1).max(MAX_JOB_ITEMS),
        checklists,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ collection, items, checklists: mode }) =>
      runTool(() =>
        withActor(ctx.actor, async () => {
          const id = await startImportJob(ctx.userId, items.map((item) => ({
            sourcePath: item.source_path,
            expected: (err: unknown) => err instanceof ToolInputError,
            run: async () => {
              const body = await importBody(ctx, item.collection ?? collection, { ...item, checklists: mode });
              const results = await applyImportCards(ctx.userId, body, { split: true });
              return {
                outcome: results.every((r) => r.deduplicated) ? "deduplicated" as const : "created" as const,
                rootTaskIds: results.map((r) => r.rootTaskId),
              };
            },
          })));
          return `Started job:${id} with ${plural(items.length, "item")}. Read it with get_import_job.`;
        }),
      ),
  );

  server.registerTool(
    "get_import_job",
    {
      title: "Import job report",
      description: "Progress and per-item outcome of a start_import_job call. Kept for 24 hours.",
      inputSchema: { job_id: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ job_id }) =>
      runTool(async () => {
        assertUuid(job_id, "job id");
        const job = await getImportJob(ctx.userId, job_id);
        const count = (outcome: string) => job.results.filter((r) => r.outcome === outcome).length;
        const lines = job.results.map((r) =>
          r.outcome === "failed"
            ? `failed ${r.sourcePath} · ${r.reason}`
            : `${r.outcome} ${r.sourcePath} · ${r.rootTaskIds!.map((id) => `id:${id}`).join(", ")}`,
        );
        const note = job.status === "interrupted" ? " Send the same items again to finish; nothing is duplicated." : "";
        return [
          `Job ${job.status}: ${job.results.length} of ${job.total} processed. ${count("created")} created, ${count("deduplicated")} deduplicated, ${count("failed")} failed.${note}`,
          ...lines,
        ].join("\n");
      }),
  );

  server.registerTool(
    "undo_import",
    {
      title: "Undo a Markdown import",
      description: "Remove what an import created. Tasks changed since the import (edited, completed, moved, commented or given new subtasks) and their parents are kept and listed.",
      inputSchema: { manifest_id: z.string().describe("The manifest:... id an import returned") },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    ({ manifest_id }) =>
      runTool(() =>
        withActor(ctx.actor, async () => {
          assertUuid(manifest_id, "manifest id");
          const r = await undoMarkdownImport(ctx.userId, manifest_id);
          return `Undone manifest:${r.manifestId}: deleted ${r.deleted.length}, kept ${r.kept.length}${r.kept.length ? ` (${r.kept.map((id) => `id:${id}`).join(", ")})` : ""}`;
        }),
      ),
  );
}
