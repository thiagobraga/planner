import {
  completeTask,
  moveTask,
  reopenTask,
  updateTask,
} from "../services/taskService.js";
import { attachLabelsAndFields } from "../services/task/attach.js";
import { listCollections } from "../services/collectionService.js";
import { setTaskFields } from "../services/customField/values.js";
import { getAccessibleTask } from "../services/task/access.js";
import { formatTask } from "../services/task/format.js";
import type { McpAuthContext, McpTaskFields, McpTaskLike, McpTaskPlace } from "../types/mcp.js";
import { END_OF_LIST } from "./confirm.js";
import { formatTaskLine } from "./format.js";
import { withPlacement } from "./listing.js";
import {
  assertUuid,
  resolveCollection,
  resolveDue,
  resolveFieldChanges,
  resolveLabels,
  resolveSection,
  resolveStatus,
  ToolInputError,
  withRecurrenceOptions,
} from "./resolve.js";
import { collectionNameMap, getUserTimezone } from "./toolkit.js";
import type { CreateTaskInput, UpdateTaskInput } from "../types/task.js";

/** The line every write answers with, so the result needs no second read. */
export async function describeTask(ctx: McpAuthContext, task: McpTaskLike): Promise<string> {
  const [placed] = await withPlacement([task]);
  return formatTaskLine(placed!, await collectionNameMap(ctx.userId));
}

export async function reloadTask(ctx: McpAuthContext, id: string) {
  const [task] = await attachLabelsAndFields([formatTask(await getAccessibleTask(id, ctx.userId))]);
  return task!;
}

export async function setStatus(ctx: McpAuthContext, id: string, status: string | null): Promise<void> {
  const task = await getAccessibleTask(id, ctx.userId);
  const statusId = status === null ? null : (await resolveStatus(ctx.userId, task.collection_id, status)).id;
  if (task.status_id === statusId) return;
  await moveTask(id, ctx.userId, {
    parentTaskId: null,
    statusId,
    scope: { kind: "status", collectionId: task.collection_id, statusId },
    position: END_OF_LIST,
  }, { preserveParent: true });
}

export async function setFields(ctx: McpAuthContext, id: string, args: McpTaskFields): Promise<void> {
  const timeZone = await getUserTimezone(ctx.userId);
  const input: UpdateTaskInput = {};
  if (args.title !== undefined) input.title = args.title;
  if (args.notes !== undefined) input.description = args.notes;
  if (args.priority !== undefined) input.priority = args.priority;
  if (args.type !== undefined) input.type = args.type;
  if (args.duration_minutes !== undefined) input.durationMinutes = args.duration_minutes;
  if (typeof args.due !== "string" && (args.from_completion !== undefined || args.until !== undefined)) {
    throw new ToolInputError('from_completion and until need a repeating due such as "every saturday".');
  }
  if (args.due === null) {
    Object.assign(input, { dueDate: null, dueTime: null, recurrenceRule: null });
  } else if (args.due !== undefined) {
    const options = { fromCompletion: args.from_completion, until: args.until };
    const due = withRecurrenceOptions(resolveDue(args.due, timeZone, ctx.now()), options, timeZone, ctx.now());
    Object.assign(input, { dueDate: due.dueDate, dueTime: due.dueTime, recurrenceRule: due.recurrenceRule });
  }
  if (args.deadline === null) {
    Object.assign(input, { deadlineDate: null, deadlineTime: null });
  } else if (args.deadline !== undefined) {
    const deadline = resolveDue(args.deadline, timeZone, ctx.now());
    Object.assign(input, { deadlineDate: deadline.dueDate, deadlineTime: deadline.dueTime });
  }
  if (args.labels) input.labelIds = await resolveLabels(ctx.userId, args.labels);
  const fieldChanges = args.fields ? await resolveFieldChanges(ctx.userId, args.fields, await reloadTask(ctx, id)) : [];
  if (Object.keys(input).length > 0) await updateTask(id, ctx.userId, input);
  if (fieldChanges.length > 0) await setTaskFields(id, ctx.userId, fieldChanges);
}

/** The collection createTask will put the task in, which decides the custom fields it can have. */
export async function destinationCollectionId(ctx: McpAuthContext, input: CreateTaskInput): Promise<string | undefined> {
  if (input.parentTaskId) return (await getAccessibleTask(input.parentTaskId, ctx.userId)).collection_id;
  if (input.collectionId) return input.collectionId;
  return (await listCollections(ctx.userId)).find((c) => c.isInbox && c.userId === ctx.userId)?.id;
}

export async function setCompleted(ctx: McpAuthContext, id: string, completed: boolean): Promise<void> {
  if (completed) await completeTask(id, ctx.userId);
  else await reopenTask(id, ctx.userId);
}

export async function placeTask(ctx: McpAuthContext, id: string, place: McpTaskPlace): Promise<void> {
  const { collection, section, parent, position } = place;
  if (collection === undefined && section === undefined && parent === undefined && position === undefined) {
    throw new ToolInputError("Pass a collection, section, parent or position.");
  }
  const input: UpdateTaskInput = {};
  let collectionId: string | undefined;
  if (collection !== undefined) {
    collectionId = (await resolveCollection(ctx.userId, collection)).id;
    input.collectionId = collectionId;
    input.sectionId = null;
  }
  if (section === null) {
    input.sectionId = null;
  } else if (section !== undefined) {
    if (!collectionId) {
      throw new ToolInputError("Give the collection too when moving into a section, so the section name is unambiguous.");
    }
    input.sectionId = (await resolveSection(ctx.userId, collectionId, section)).id;
  }

  if (parent === undefined) {
    // updateTask ignores sectionId when collectionId is in the same call.
    const before = await getAccessibleTask(id, ctx.userId);
    if (collectionId !== undefined && collectionId !== before.collection_id) {
      await updateTask(id, ctx.userId, { collectionId });
    }
    if (input.sectionId !== undefined) await updateTask(id, ctx.userId, { sectionId: input.sectionId });
    if (position === undefined) return;
    const task = await getAccessibleTask(id, ctx.userId);
    await moveTask(id, ctx.userId, {
      parentTaskId: null,
      scope: { kind: "collection", collectionId: task.collection_id },
      position,
    }, { preserveParent: true });
    return;
  }

  if (parent !== null) {
    if (collection !== undefined || section !== undefined) {
      throw new ToolInputError("A parent sets the destination collection and section.");
    }
    assertUuid(parent, "parent task id");
  }
  const task = await getAccessibleTask(id, ctx.userId);
  const destination = parent === null ? task : await getAccessibleTask(parent, ctx.userId);
  await moveTask(id, ctx.userId, {
    parentTaskId: parent,
    collectionId: input.collectionId,
    sectionId: input.sectionId,
    scope: { kind: "collection", collectionId: input.collectionId ?? destination.collection_id },
    position: position ?? END_OF_LIST,
  });
}
