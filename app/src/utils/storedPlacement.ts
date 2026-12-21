import { compareSiblings } from './taskProjection';
import type { Task } from '../types/task';

export interface StoredPlacement {
  /** Index among the siblings in stored order, as the server counts it. */
  position: number;
  /** Stored-order sibling the moved task goes right after; null puts it first. */
  afterTaskId: string | null;
  /** Estimate of the order value the server will write. */
  orderValue: number;
}

/**
 * Translate a drop slot picked in completed-last display order into stored order.
 *
 * `displaySiblings` are the siblings the moved task lands among (the moved
 * subtree excluded), open ones first. A drop that falls in the other group's
 * zone is pulled to the edge of its own: an open task dropped among completed
 * ones ends the open tasks, a completed one dropped among open ones starts the
 * completed tasks. The slot is then expressed against a neighbour from the
 * moved task's own group, because that is the only order the group keeps.
 */
export function placeInStoredOrder(displaySiblings: Task[], slot: number, movedIsCompleted: boolean): StoredPlacement {
  const openCount = displaySiblings.filter((task) => !task.isCompleted).length;
  const at = movedIsCompleted ? Math.max(slot, openCount) : Math.min(slot, openCount);
  const prev = displaySiblings[at - 1];
  const next = displaySiblings[at];
  const stored = [...displaySiblings].sort((a, b) => compareSiblings(a, b));
  const sameGroup = (task: Task | undefined) => task !== undefined && task.isCompleted === movedIsCompleted;

  let afterTaskId: string | null;
  if (sameGroup(prev) || !sameGroup(next)) afterTaskId = prev?.id ?? null;
  else afterTaskId = stored[stored.indexOf(next!) - 1]?.id ?? null;

  const afterIndex = afterTaskId === null ? -1 : stored.findIndex((task) => task.id === afterTaskId);
  const before = stored[afterIndex]?.orderValue;
  const after = stored[afterIndex + 1]?.orderValue;
  const orderValue =
    before !== undefined && after !== undefined ? Math.floor((before + after) / 2)
      : before !== undefined ? before + 1000
        : after !== undefined ? after - 1000
          : 0;
  return { position: afterIndex + 1, afterTaskId, orderValue };
}
