import { parseDuePhrase } from "../services/dateService.js";
import { listCollections } from "../services/collectionService.js";
import { listStatuses } from "../services/statusService.js";
import { listLabels } from "../services/labelService.js";
import { listCustomFields } from "../services/customFieldService.js";
import { validateFieldValue } from "../services/customField/validate.js";
import { listSections } from "../services/sectionService.js";
import { listGroups, listHabits } from "../services/habitService.js";
import { localDateInTimezone } from "../services/viewService.js";
import type { TaskFieldChange } from "../types/customField.js";
import type { McpCustomFieldArgs, NamedRef, ResolvedDue } from "../types/mcp.js";
import type { RecurrenceRule } from "../types/recurrence.js";
import { AppError } from "../utils/AppError.js";
import { statusNamePattern } from "../utils/statusName.js";

/** A failure the agent can fix by changing its arguments; surfaced as a tool error, not a crash. */
export class ToolInputError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user's calendar date, e.g. "2026-10-06", wherever the server runs. */
export function todayFor(timeZone: string, now: Date): string {
  return localDateInTimezone(now, timeZone);
}

/** Natural-language or ISO due date in the user's timezone; see parseDuePhrase. */
export function resolveDue(phrase: string, timeZone: string, now: Date): ResolvedDue {
  try {
    return parseDuePhrase(phrase, timeZone, now);
  } catch {
    throw new ToolInputError(
      `Could not understand the date "${phrase}". Try "today", "tomorrow", "friday", "next friday 3pm", "in 3 days", "dec 24", "every monday" or YYYY-MM-DD.`,
    );
  }
}

/** Layers the agent's `from_completion` / `until` options onto the rule parsed from `due`. */
export function withRecurrenceOptions(
  due: ResolvedDue,
  options: { fromCompletion?: boolean; until?: string },
  timeZone: string,
  now: Date,
): ResolvedDue {
  if (options.fromCompletion === undefined && options.until === undefined) return due;
  if (!due.recurrenceRule) {
    throw new ToolInputError('from_completion and until need a repeating due such as "every saturday".');
  }
  const rule: RecurrenceRule = { ...due.recurrenceRule };
  if (options.fromCompletion !== undefined) rule.fromCompletion = options.fromCompletion;
  if (options.until !== undefined) rule.until = resolveDue(options.until, timeZone, now).dueDate;
  return { ...due, recurrenceRule: rule };
}

function pickByName<T extends NamedRef>(items: T[], ref: string, kind: "collection" | "status" | "label" | "habit" | "habit group" | "section" | "custom field"): T {
  const byId = items.find((item) => item.id === ref);
  if (byId) return byId;

  let matches: T[];
  if (kind === "status") {
    const exact = items.find((item) => item.name === ref);
    if (exact) return exact;
    const pattern = statusNamePattern(ref);
    matches = items.filter((item) => pattern.test(item.name));
  } else {
    const wanted = (kind === "custom field" ? ref.trim() : ref.trim().replace(/^[#@]/, "")).toLowerCase();
    matches = items.filter((item) => item.name.toLowerCase() === wanted);
  }
  if (matches.length === 1) return matches[0]!;

  const listing = (list: T[]) => list.map((item) => `${item.name} (id:${item.id})`).join(", ");
  if (matches.length > 1) {
    throw new ToolInputError(`More than one ${kind} is named "${ref}": ${listing(matches)}. Pass the id instead.`);
  }
  const scope = kind === "status" ? " in the task's collection" : kind === "section" ? " in that collection" : "";
  throw new ToolInputError(
    items.length === 0
      ? `No ${kind} named "${ref}"${scope}. There are none yet.`
      : `No ${kind} named "${ref}"${scope}. Available: ${listing(items)}.`,
  );
}

export async function resolveCollection(userId: string, ref: string): Promise<NamedRef> {
  const collections = (await listCollections(userId)).filter((c) => !c.isArchived);
  return pickByName(collections, ref, "collection");
}

export async function resolveStatus(userId: string, collectionId: string, ref: string): Promise<NamedRef> {
  return pickByName(await listStatuses(collectionId, userId), ref, "status");
}

export async function resolveLabels(userId: string, refs: string[]): Promise<string[]> {
  if (refs.length === 0) return [];
  const labels = await listLabels(userId);
  return refs.map((ref) => pickByName(labels, ref, "label").id);
}

export async function resolveHabit(userId: string, ref: string): Promise<NamedRef> {
  return pickByName(await listHabits(userId), ref, "habit");
}

export async function resolveHabitGroup(userId: string, ref: string): Promise<NamedRef> {
  return pickByName(await listGroups(userId), ref, "habit group");
}

export async function resolveLabel(userId: string, ref: string): Promise<NamedRef> {
  return pickByName(await listLabels(userId), ref, "label");
}

export async function resolveSection(userId: string, collectionId: string, ref: string): Promise<NamedRef> {
  return pickByName(await listSections(collectionId, userId), ref, "section");
}

export async function resolveCustomField(userId: string, ref: string, collectionId?: string): Promise<NamedRef> {
  const fields = await listCustomFields(userId);
  return pickByName(collectionId ? fields.filter((f) => f.collectionId === collectionId) : fields, ref, "custom field");
}

/**
 * Checks every name and value before the caller writes anything. When a name
 * fits several fields, a collection's wins over a personal one, and among those
 * the one already set on the task; clearing looks for a set one first.
 */
export async function resolveFieldChanges(
  userId: string,
  args: McpCustomFieldArgs,
  task: { collectionId?: string; fields?: { fieldId: string }[] },
): Promise<TaskFieldChange[]> {
  const set = new Set(task.fields?.map((field) => field.fieldId));
  const offered = (await listCustomFields(userId))
    .filter((field) => field.userId !== null || field.collectionId === task.collectionId || set.has(field.id));

  const changes = Object.entries(args).map(([ref, input]): TaskFieldChange => {
    const wanted = ref.trim().toLowerCase();
    const matches = offered.filter((field) => field.id === ref || field.name.toLowerCase() === wanted);
    const rank = (field: (typeof offered)[number]) =>
      (input === null && !set.has(field.id) ? 4 : 0) + (field.userId === null ? 0 : 2) + (set.has(field.id) ? 0 : 1);
    const best = Math.min(...matches.map(rank));
    const field = pickByName(matches.length > 0 ? matches.filter((match) => rank(match) === best) : offered, ref, "custom field");
    if (input === null) return { kind: "replace", fieldId: field.id, values: [] };
    const adding = typeof input === "object" && "add" in input;
    try {
      const values = [adding ? input.add : input].flat().map((entry) => validateFieldValue(typeof entry === "string" ? { value: entry } : entry));
      return { kind: adding ? "add" : "replace", fieldId: field.id, values };
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      const [detail] = err.details as { field: string; message: string }[];
      throw new ToolInputError(`${field.name}: ${detail.field} - ${detail.message}`);
    }
  });
  if (new Set(changes.map((change) => change.fieldId)).size < changes.length) {
    throw new ToolInputError("Give each custom field once.");
  }
  return changes;
}

export function assertUuid(value: string, what = "id"): void {
  if (!UUID.test(value)) {
    throw new ToolInputError(`"${value}" is not a valid ${what}. Use the id:... value from a listing.`);
  }
}
