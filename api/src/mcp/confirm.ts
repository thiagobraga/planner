import { z } from "zod";
import { ToolInputError } from "./resolve.js";

export const END_OF_LIST = Number.MAX_SAFE_INTEGER;

export const confirmName = z
  .string()
  .optional()
  .describe("Exact name of the thing being deleted. Required when the delete would take other data with it.");

/**
 * A delete that reaches further than the thing named has to be asked for twice:
 * the first call reports what would go, the second repeats the exact name.
 */
export function requireConfirm(name: string, confirm: string | undefined, losses: [number, string][]): void {
  const lost = losses.filter(([count]) => count > 0).map(([count, noun]) => plural(count, noun));
  if (lost.length === 0 || confirm === name) return;
  throw new ToolInputError(
    `Nothing was deleted. Deleting "${name}" also removes ${lost.join(", ")}. To go ahead, call again with confirm: "${name}".`,
  );
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
