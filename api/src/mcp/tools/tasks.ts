import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
} from "../../services/taskService.js";
import { MAX_VALUES_PER_FIELD } from "../../services/customField/validate.js";
import { postponeRecurringTask, previewPostponeDate } from "../../services/task/postpone.js";
import { AppError } from "../../utils/AppError.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { dateKey } from "../format.js";
import { describeTask, destinationCollectionId, placeTask, reloadTask, setCompleted, setFields, setStatus } from "../taskOps.js";
import {
  assertUuid,
  resolveCollection,
  resolveDue,
  resolveFieldChanges,
  resolveLabels,
  ToolInputError,
  withRecurrenceOptions,
} from "../resolve.js";
import { getUserTimezone, runTool } from "../toolkit.js";
import type { CreateTaskInput } from "../../types/task.js";

const MAX_RESCHEDULE = 100;
const MAX_BULK = 100;

const DATE_HINT = 'Natural language in the user\'s timezone ("tomorrow", "next friday 3pm", "every monday") or YYYY-MM-DD.';

const taskId = z.string().describe("Task id (the id:... value from a listing)");

const fromCompletion = z
  .boolean()
  .optional()
  .describe("With a repeating due: count the next occurrence from the day the task is completed instead of its scheduled date.");
const until = z
  .string()
  .optional()
  .describe(`With a repeating due: last day an occurrence may fall on. ${DATE_HINT}`);

const oneFieldValue = z.union([z.string(), z.strictObject({ value: z.string(), url: z.string().nullable().optional() })]);
const fieldValues = z.union([oneFieldValue, z.array(oneFieldValue).min(1).max(MAX_VALUES_PER_FIELD)]);
const fieldValue = z.union([fieldValues, z.strictObject({ add: fieldValues })]);
const FIELDS_HINT = 'Custom fields by name (see list_custom_fields), e.g. {"PR": "649"}. Use {"value": "Login screen", "url": "https://..."} to give a value its own link. A field can have several values: a value or a list like ["688", "690"] replaces them all, and {"add": "690"} adds to them.';

export function registerTaskTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "create_task",
    {
      title: "Create task",
      description: "Add a task. With a parent it inherits the parent’s collection and section. Otherwise, without a collection it lands in the Inbox. Collections and labels may be given by name.",
      inputSchema: {
        title: z.string().min(1).max(500),
        notes: z.string().max(10_000).optional(),
        due: z.string().optional().describe(DATE_HINT),
        from_completion: fromCompletion,
        until,
        deadline: z.string().optional().describe(DATE_HINT),
        duration_minutes: z.number().int().min(1).max(1440).optional(),
        priority: z.number().int().min(1).max(4).optional().describe("1 is highest, 4 is none"),
        collection: z.string().optional().describe("Collection name or id"),
        parent: taskId.optional().describe("Parent task id. Omit collection when using a parent."),
        labels: z.array(z.string()).max(20).optional().describe("Existing label names or ids"),
        fields: z.record(z.string(), fieldValue).optional().describe(FIELDS_HINT),
        type: z.enum(["task", "note", "event"]).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) =>
      runTool(async () => {
        const timeZone = await getUserTimezone(ctx.userId);
        const input: CreateTaskInput = { title: args.title, description: args.notes, priority: args.priority, type: args.type, durationMinutes: args.duration_minutes };
        if (!args.due && (args.from_completion !== undefined || args.until !== undefined)) {
          throw new ToolInputError('from_completion and until need a repeating due such as "every saturday".');
        }
        if (args.due) {
          const options = { fromCompletion: args.from_completion, until: args.until };
          const due = withRecurrenceOptions(resolveDue(args.due, timeZone, ctx.now()), options, timeZone, ctx.now());
          Object.assign(input, { dueDate: due.dueDate, dueTime: due.dueTime, recurrenceRule: due.recurrenceRule });
        }
        if (args.deadline) {
          const deadline = resolveDue(args.deadline, timeZone, ctx.now());
          Object.assign(input, { deadlineDate: deadline.dueDate, deadlineTime: deadline.dueTime });
        }
        if (args.parent !== undefined) {
          if (args.collection !== undefined) throw new ToolInputError("Pass either parent or collection.");
          assertUuid(args.parent, "parent task id");
          input.parentTaskId = args.parent;
        }
        if (args.collection) input.collectionId = (await resolveCollection(ctx.userId, args.collection)).id;
        if (args.labels) input.labelIds = await resolveLabels(ctx.userId, args.labels);

        const fieldChanges = args.fields
          ? await resolveFieldChanges(ctx.userId, args.fields, { collectionId: await destinationCollectionId(ctx, input) })
          : [];

        return `Created ${await describeTask(ctx, await createTask(ctx.userId, input, fieldChanges))}`;
      }),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update task",
      description: "Change a task's title, notes, due date, deadline, priority, labels or custom fields. Pass null to clear due, deadline or notes. labels replaces the whole set. To change status, send it in a separate call with only id and status.",
      inputSchema: {
        id: taskId,
        status: z.string().nullable().optional().describe("Status name or id in the task’s collection. A completion status completes the task and its subtasks. Null puts it back in the first open status, or the completion status if it is completed."),
        title: z.string().min(1).max(500).optional(),
        notes: z.string().max(10_000).nullable().optional(),
        due: z.string().nullable().optional().describe(`${DATE_HINT} null clears it.`),
        from_completion: fromCompletion,
        until,
        deadline: z.string().nullable().optional().describe(`${DATE_HINT} null clears it.`),
        priority: z.number().int().min(1).max(4).optional(),
        labels: z.array(z.string()).max(20).optional(),
        fields: z.record(z.string(), fieldValue.nullable()).optional().describe(`${FIELDS_HINT} null clears all values of a field; fields left out stay as they are.`),
        type: z.enum(["task", "note", "event"]).optional(),
        duration_minutes: z.number().int().min(1).max(1440).nullable().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      runTool(async () => {
        assertUuid(args.id, "task id");
        const { id, status, ...edits } = args;
        if (status === undefined) {
          await setFields(ctx, id, edits);
        } else {
          if (Object.values(edits).some((value) => value !== undefined)) {
            throw new ToolInputError("Send status in a separate update_task call with only id and status.");
          }
          await setStatus(ctx, id, status);
        }
        return `Updated ${await describeTask(ctx, await reloadTask(ctx, id))}`;
      }),
  );

  server.registerTool(
    "complete_task",
    {
      title: "Complete task",
      description: "Check a task off. A recurring task is completed and its next occurrence is scheduled.",
      inputSchema: { id: taskId },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id }) =>
      runTool(async () => {
        assertUuid(id, "task id");
        const task = await completeTask(id, ctx.userId);
        const next = task.recurrenceRule ? " The next occurrence was scheduled." : "";
        return `Completed ${await describeTask(ctx, task)}${next}`;
      }),
  );

  server.registerTool(
    "reopen_task",
    {
      title: "Reopen task",
      description: "Uncheck a completed task.",
      inputSchema: { id: taskId },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id }) =>
      runTool(async () => {
        assertUuid(id, "task id");
        return `Reopened ${await describeTask(ctx, await reopenTask(id, ctx.userId))}`;
      }),
  );

  server.registerTool(
    "move_task",
    {
      title: "Move task",
      description: "Move a task to another collection or section, reparent its whole subtree, or reorder it. Use parent: null to promote it to the top level.",
      inputSchema: {
        id: taskId,
        collection: z.string().optional().describe("Destination collection name or id"),
        section: z.string().nullable().optional().describe("Section name or id in the destination collection; null for no section"),
        parent: taskId.nullable().optional().describe("Parent task id; omit collection and section when setting a parent id."),
        position: z.number().int().min(0).optional().describe("Zero-based place among its siblings"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id, ...place }) =>
      runTool(async () => {
        assertUuid(id, "task id");
        await placeTask(ctx, id, place);
        return `Moved ${await describeTask(ctx, await reloadTask(ctx, id))}`;
      }),
  );

  server.registerTool(
    "postpone_task",
    {
      title: "Postpone recurring task",
      description: "Skip a recurring task to its next occurrence without completing it.",
      inputSchema: { id: taskId },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ id }) =>
      runTool(async () => {
        assertUuid(id, "task id");
        const { dueDate } = await reloadTask(ctx, id);
        if (!dueDate || !(await previewPostponeDate(id, ctx.userId, ctx.now()))) {
          throw new ToolInputError("Only an open recurring task with a next occurrence can be postponed.");
        }
        return `Postponed ${await describeTask(ctx, await postponeRecurringTask(id, ctx.userId, dateKey(dueDate), ctx.now()))}`;
      }),
  );

  server.registerTool(
    "bulk_update_tasks",
    {
      title: "Bulk update tasks",
      description: `Apply the same change to up to ${MAX_BULK} tasks: move, reschedule, set priority, labels or status, complete or reopen. Each task succeeds or fails on its own.`,
      inputSchema: {
        ids: z.array(z.string()).min(1).max(MAX_BULK),
        collection: z.string().optional().describe("Destination collection name or id"),
        section: z.string().nullable().optional(),
        due: z.string().nullable().optional().describe(`${DATE_HINT} null clears it.`),
        deadline: z.string().nullable().optional(),
        priority: z.number().int().min(1).max(4).optional(),
        labels: z.array(z.string()).max(20).optional().describe("Replaces each task's labels"),
        status: z.string().nullable().optional(),
        completed: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ ids, collection, section, status, completed, ...fields }) =>
      runTool(async () => {
        const moves = collection !== undefined || section !== undefined;
        const edits = Object.values(fields).some((value) => value !== undefined);
        if (!moves && !edits && status === undefined && completed === undefined) {
          throw new ToolInputError("Pass at least one change.");
        }
        if (status !== undefined && completed !== undefined) {
          throw new ToolInputError("Pass status or completed, not both: a completion status already completes the task.");
        }
        const lines: string[] = [];
        let done = 0;
        for (const id of ids) {
          try {
            assertUuid(id, "task id");
            if (moves) await placeTask(ctx, id, { collection, section });
            if (edits) await setFields(ctx, id, fields);
            if (status !== undefined) await setStatus(ctx, id, status);
            if (completed !== undefined) await setCompleted(ctx, id, completed);
            lines.push(`ok ${await describeTask(ctx, await reloadTask(ctx, id))}`);
            done++;
          } catch (err) {
            if (!(err instanceof ToolInputError || err instanceof AppError)) console.error("[mcp] bulk item failed:", err);
            const reason = err instanceof ToolInputError || err instanceof AppError ? err.message : "internal error";
            lines.push(`failed id:${id} · ${reason}`);
          }
        }
        return [`Changed ${done} of ${ids.length}.`, ...lines].join("\n");
      }),
  );

  server.registerTool(
    "reschedule_tasks",
    {
      title: "Reschedule tasks",
      description: `Give up to ${MAX_RESCHEDULE} tasks the same new due date, e.g. push everything overdue to tomorrow. Recurrence is kept.`,
      inputSchema: {
        ids: z.array(z.string()).min(1).max(MAX_RESCHEDULE),
        due: z.string().describe(DATE_HINT),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ ids, due }) =>
      runTool(async () => {
        const resolved = resolveDue(due, await getUserTimezone(ctx.userId), ctx.now());
        const lines: string[] = [];
        for (const id of ids) {
          try {
            assertUuid(id, "task id");
            const task = await updateTask(id, ctx.userId, { dueDate: resolved.dueDate, dueTime: resolved.dueTime });
            lines.push(`ok ${task.title} · id:${id}`);
          } catch (err) {
            lines.push(`failed id:${id} · ${(err as Error).message}`);
          }
        }
        const failed = lines.filter((line) => line.startsWith("failed")).length;
        return [`Rescheduled ${ids.length - failed} of ${ids.length} to ${resolved.dueDate}.`, ...lines].join("\n");
      }),
  );

  server.registerTool(
    "delete_task",
    {
      title: "Delete task",
      description: "Permanently delete a task and its subtasks. Prefer complete_task for finished work.",
      inputSchema: { id: taskId },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ id }) =>
      runTool(async () => {
        assertUuid(id, "task id");
        await deleteTask(id, ctx.userId);
        return `Deleted task id:${id}.`;
      }),
  );
}
