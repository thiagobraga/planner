import type { TreeNode } from '../types/task';

/**
 * The parent id for a task once it sits at `newIndent`: the nearest preceding
 * task exactly one level shallower. Returns `null` at the top level (indent 0)
 * or when no such ancestor exists.
 */
export function getParentCandidate<T extends TreeNode>(
  tasks: T[],
  index: number,
  newIndent: number,
): string | null {
  if (newIndent <= 0) return null;
  for (let i = index - 1; i >= 0; i--) {
    if ((tasks[i]?.indent ?? 0) === newIndent - 1) return tasks[i]!.id;
  }
  return null;
}
