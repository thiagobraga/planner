import crypto from "node:crypto";
import type { DocumentNode } from "../../contracts/document.js";
import type { MarkdownImportInput, ParsedTask } from "../../types/import.js";
import { MAX_DEPTH, validationError } from "../task/validation.js";
import { UUID_RE } from "../document/schema.js";
import { parseMarkdown } from "./markdownParse.js";

const MAX_SOURCE_CHARS = 200_000;
const MAX_IMPORT_TASKS = 200;
export const TASK_SECTION_TITLE = "Tasks (task.md)";

export interface NormalizedImport {
  sourcePath: string;
  title: string;
  plan: string;
  task: string | null;
  collectionId: string;
  parentTaskId: string | null;
  checklists: "tasks" | "text";
  /** Absent unless asked for, so the source hash of a plain import does not change. */
  dueDate?: string;
  dueTime?: string;
  sectionId?: string;
  statusId?: string;
  completed?: boolean;
}

function cardFields(input: Partial<MarkdownImportInput>) {
  const fields: Pick<NormalizedImport, "dueDate" | "dueTime" | "sectionId" | "statusId" | "completed"> = {};
  const take = (field: "dueDate" | "dueTime" | "sectionId" | "statusId", pattern: RegExp, expected: string) => {
    const value = input[field];
    if (value === undefined || value === null) return;
    if (typeof value !== "string" || !pattern.test(value)) throw validationError(field, `${field} must be ${expected}`);
    fields[field] = value;
  };
  take("dueDate", /^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
  take("dueTime", /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "HH:MM");
  take("sectionId", UUID_RE, "a uuid");
  take("statusId", UUID_RE, "a uuid");
  if (input.completed !== undefined) {
    if (typeof input.completed !== "boolean") throw validationError("completed", "completed must be a boolean");
    fields.completed = input.completed;
  }
  if (fields.dueTime && !fields.dueDate) throw validationError("dueTime", "dueTime needs a dueDate");
  return fields;
}

/** Boundary validation: shapes, sizes and ids. Access is checked against the database later. */
export function normalizeImport(body: unknown): NormalizedImport {
  const input = (body ?? {}) as Partial<MarkdownImportInput>;
  const text = (field: keyof MarkdownImportInput, max: number, required = true): string | null => {
    const value = input[field];
    if (value === undefined || value === null) {
      if (required) throw validationError(field, `${field} is required`);
      return null;
    }
    if (typeof value !== "string") throw validationError(field, `${field} must be a string`);
    if (value.length > max) throw validationError(field, `${field} is longer than ${max} characters`);
    return value;
  };
  const sourcePath = text("sourcePath", 512)!.trim();
  const title = text("title", 500)!.trim();
  if (!sourcePath) throw validationError("sourcePath", "sourcePath is required");
  if (!title) throw validationError("title", "title is required");
  const collectionId = text("collectionId", 64)!;
  if (!UUID_RE.test(collectionId)) throw validationError("collectionId", "collectionId must be a uuid");
  const parentTaskId = text("parentTaskId", 64, false);
  if (parentTaskId && !UUID_RE.test(parentTaskId)) throw validationError("parentTaskId", "parentTaskId must be a uuid");
  const checklists = input.checklists ?? "tasks";
  if (checklists !== "tasks" && checklists !== "text") throw validationError("checklists", "checklists must be tasks or text");
  return {
    sourcePath,
    title,
    plan: text("plan", MAX_SOURCE_CHARS)!,
    task: text("task", MAX_SOURCE_CHARS, false),
    collectionId,
    parentTaskId,
    checklists,
    ...cardFields(input),
  };
}

/** Same hash means the same request: same source bytes, destination and options. */
export function importHash(input: NormalizedImport): string {
  // Key order and omitted-when-unset fields keep hashes of earlier imports valid.
  const { title, plan, task, collectionId, parentTaskId, checklists, dueDate, dueTime, sectionId, statusId, completed } = input;
  const content = { title, plan, task, collectionId, parentTaskId, checklists, dueDate, dueTime, sectionId, statusId, completed };
  return crypto.createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

export interface BuiltImport {
  blocks: DocumentNode[];
  tasks: ParsedTask[];
  warnings: string[];
}

/**
 * Cut a build into cards of at most 200 subtasks each, between top-level
 * checklist items, so every card keeps the prose around its own items.
 */
function splitBuild(built: BuiltImport): BuiltImport[] {
  const byKey = new Map(built.tasks.map((task) => [task.key, task]));
  const parts: BuiltImport[] = [{ blocks: [], tasks: [], warnings: built.warnings }];
  let held = 0;
  for (const block of built.blocks) {
    const task = block.type === "taskReference" ? byKey.get(String(block.attrs?.key)) : undefined;
    if (task) {
      const size = countTasks([task]);
      if (size > MAX_IMPORT_TASKS) throw validationError("plan", `One checklist item holds more than ${MAX_IMPORT_TASKS} subtasks`);
      if (held + size > MAX_IMPORT_TASKS) {
        parts.push({ blocks: [], tasks: [], warnings: built.warnings });
        held = 0;
      }
      held += size;
      parts.at(-1)!.tasks.push(task);
    }
    parts.at(-1)!.blocks.push(block);
  }
  return parts;
}

/** The cards an import makes: one, or several when `split` allows more than 200 subtasks. */
export function buildCards(input: NormalizedImport, rootDepth: number, split: boolean): { input: NormalizedImport; built: BuiltImport }[] {
  const built = buildImport(input, rootDepth);
  const total = countTasks(built.tasks);
  if (total <= MAX_IMPORT_TASKS) return [{ input, built }];
  if (!split) throw validationError("plan", `An import creates at most ${MAX_IMPORT_TASKS} subtasks; this one has ${total}`);
  const parts = splitBuild(built);
  return parts.map((part, index) => ({
    input: {
      ...input,
      sourcePath: index === 0 ? input.sourcePath : `${input.sourcePath}#${index + 1}`,
      title: `${input.title.slice(0, 480)} (${index + 1}/${parts.length})`,
    },
    built: part,
  }));
}

/** Parse plan.md and task.md into one document; task.md keeps its own heading. */
function buildImport(input: NormalizedImport, rootDepth: number): BuiltImport {
  const maxDepth = MAX_DEPTH - rootDepth;
  const options = { checklists: input.checklists, maxDepth };
  const plan = parseMarkdown(input.plan, { ...options, keyPrefix: "p" });
  const blocks = [...plan.blocks];
  const tasks = [...plan.tasks];
  const warnings = [...plan.warnings];
  if (input.task !== null && input.task.trim() !== "") {
    const task = parseMarkdown(input.task, { ...options, keyPrefix: "k" });
    blocks.push({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: TASK_SECTION_TITLE }] }, ...task.blocks);
    tasks.push(...task.tasks);
    warnings.push(...task.warnings.map((warning) => `task.md: ${warning}`));
  }
  if (maxDepth < 1 && tasks.length > 0) throw validationError("parentTaskId", "The parent is too deep to hold imported subtasks");
  return { blocks, tasks, warnings: [...new Set(warnings)] };
}

export function countTasks(tasks: ParsedTask[], state?: ParsedTask["state"]): number {
  return tasks.reduce((sum, task) => sum + (state === undefined || task.state === state ? 1 : 0) + countTasks(task.children, state), 0);
}

/** Swap each placeholder for a real taskReference once the task ids exist. */
export function resolveBlocks(blocks: DocumentNode[], ids: ReadonlyMap<string, string>): DocumentNode {
  return {
    type: "doc",
    content: blocks.map((block) => {
      if (block.type !== "taskReference") return block;
      const key = String(block.attrs?.key);
      return { type: "taskReference", attrs: { taskId: ids.get(key)!, blockId: key } };
    }),
  };
}
