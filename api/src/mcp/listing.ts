import { z } from "zod";
import { getTaskPlacements } from "../services/placementService.js";
import type { McpTaskGroup, McpTaskLike } from "../types/mcp.js";
import { formatTaskLine, MAX_LISTED, moreLine } from "./format.js";

export const offsetArg = z
  .number()
  .int()
  .min(0)
  .default(0)
  .describe(`Listings show ${MAX_LISTED} tasks at a time. Pass the offset the previous call gave to read on.`);

/** Adds section and status names; a status the caller already set is kept. */
export async function withPlacement<T extends McpTaskLike>(tasks: T[]): Promise<T[]> {
  const placements = await getTaskPlacements(tasks.map((t) => t.id));
  return tasks.map((task) => {
    const found = placements.get(task.id);
    return {
      ...task,
      sectionName: found?.sectionName ?? undefined,
      statusName: task.statusName !== undefined ? task.statusName : found?.statusName ?? undefined,
    };
  });
}

/**
 * One page across several headed lists. Headings appear for the groups the page
 * touches; a group with an `empty` note shows it when it has nothing at all.
 */
export async function renderTaskGroups(
  groups: McpTaskGroup[],
  collectionNames: Map<string, string>,
  offset: number,
): Promise<string> {
  const end = offset + MAX_LISTED;
  const lines: string[] = [];
  let start = 0;
  for (const group of groups) {
    const page = group.tasks.slice(Math.max(0, offset - start), Math.max(0, end - start));
    const emptyNote = group.tasks.length === 0 ? group.empty : undefined;
    if (page.length > 0 || emptyNote) {
      if (group.heading) lines.push(group.heading);
      if (emptyNote) lines.push(emptyNote);
      for (const task of await withPlacement(page)) lines.push(formatTaskLine(task, collectionNames));
    }
    start += group.tasks.length;
  }
  if (start > end) lines.push(moreLine(start - end, end));
  else if (start > 0 && offset >= start) lines.push(`No tasks past offset ${offset}; there are ${start}.`);
  return lines.join("\n");
}
