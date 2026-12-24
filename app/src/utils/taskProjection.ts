import type { FlatRow, Projection, TaskLike } from '../types/task';

// Tree-aware drag projection.
//
// The older helpers in `taskTree.ts` treat the tree as *implied* by a flat list
// plus an `indent` column, which is enough for Tab/Shift+Tab but cannot express
// a drag that lifts a whole subtree out of one list and drops it in another.
// Here `parentTaskId` is authoritative and `depth` is derived from it, so a move
// is described once - as a parent plus a sibling position - and the rendered
// indentation follows from that rather than the other way round.
//
// Everything in this file is pure: no dnd-kit, no React, no API types. That is
// what makes the projection rules exhaustively testable.

export const MAX_DEPTH = 5;

/** The page grid. One indent step of horizontal drag is one nesting level. */
export const INDENT_WIDTH = 24;

export interface FlattenOptions {
  /** Show completed siblings after the open ones. Display only: stored positions are untouched. */
  completedLast?: boolean;
}

/** Siblings order by their stored position; `createdAt` only breaks exact ties. */
export function compareSiblings<T extends TaskLike>(a: T, b: T, completedLast = false): number {
  if (completedLast) {
    const byCompleted = Number(a.isCompleted ?? false) - Number(b.isCompleted ?? false);
    if (byCompleted !== 0) return byCompleted;
  }
  const byOrder = (a.orderValue ?? 0) - (b.orderValue ?? 0);
  if (byOrder !== 0) return byOrder;
  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
}

/**
 * Flatten tasks into the parent-first order they render in.
 *
 * Deliberately tolerant of malformed data, because real lists contain rows this
 * view cannot fully explain:
 *
 * - a task whose parent is absent (filtered out, on another page, deleted) is
 *   promoted to the root instead of vanishing - hiding a task the user can still
 *   reach elsewhere is worse than showing it at the wrong depth;
 * - a parent cycle left by legacy data is broken rather than followed, so the
 *   traversal cannot spin;
 * - every input task appears exactly once in the output.
 */
export function flattenTasks<T extends TaskLike>(tasks: T[], options: FlattenOptions = {}): FlatRow<T>[] {
  const completedLast = options.completedLast ?? false;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenOf = new Map<string | null, T[]>();

  /** Walk up to a root, treating an unreachable or cyclic parent as null. */
  const rootedParent = (task: T): string | null => {
    const parentId = task.parentTaskId ?? null;
    if (parentId === null) return null;
    if (!byId.has(parentId)) return null; // orphan: promote rather than hide

    const seen = new Set<string>([task.id]);
    let cursor: string | null = parentId;
    while (cursor !== null) {
      if (seen.has(cursor)) return null; // cycle: break it at this node
      seen.add(cursor);
      cursor = byId.get(cursor)?.parentTaskId ?? null;
    }
    return parentId;
  };

  for (const task of tasks) {
    const parentId = rootedParent(task);
    const bucket = childrenOf.get(parentId);
    if (bucket) bucket.push(task);
    else childrenOf.set(parentId, [task]);
  }

  const out: FlatRow<T>[] = [];
  const visit = (parentId: string | null, depth: number): void => {
    const children = childrenOf.get(parentId);
    if (!children) return;
    for (const task of [...children].sort((a, b) => compareSiblings(a, b, completedLast))) {
      out.push({ task, id: task.id, parentId, depth });
      visit(task.id, depth + 1);
    }
  };
  visit(null, 0);

  return out;
}

/**
 * The contiguous `[root, ...descendants]` run for a dragged task.
 *
 * Because the list is parent-first, a subtree is always a single unbroken run
 * ending at the first row that is not deeper than the root - which is what lets
 * a drag move a parent and its children as one block.
 */
export function getSubtreeBlock<T extends TaskLike>(
  rows: FlatRow<T>[],
  id: string,
): FlatRow<T>[] {
  const start = rows.findIndex((r) => r.id === id);
  if (start === -1) return [];
  const rootDepth = rows[start]!.depth;
  let end = start + 1;
  while (end < rows.length && rows[end]!.depth > rootDepth) end++;
  return rows.slice(start, end);
}

/**
 * Every row's `[id, ...descendantIds]`, in one pass.
 *
 * Calling `getSubtreeBlock` per row is quadratic, which is paid on every render
 * - including every frame of a drag, where the list re-renders as the projected
 * depth changes. Walking the ancestor stack once costs O(rows x depth), and
 * depth is capped at MAX_DEPTH.
 *
 * The arrays keep the same identity for as long as the flattened rows do, which
 * is what lets a memoised row skip re-rendering while a sibling is dragged.
 */
export function buildSubtreeIndex<T extends TaskLike>(
  rows: FlatRow<T>[],
): Map<string, string[]> {
  const index = new Map<string, string[]>();
  const ancestors: string[] = [];

  for (const row of rows) {
    ancestors.length = row.depth;
    index.set(row.id, [row.id]);
    for (const ancestorId of ancestors) index.get(ancestorId)!.push(row.id);
    ancestors.push(row.id);
  }

  return index;
}

/** Remove a subtree block without splitting it. */
export function removeBlock<T extends TaskLike>(
  rows: FlatRow<T>[],
  id: string,
): { rest: FlatRow<T>[]; block: FlatRow<T>[] } {
  const block = getSubtreeBlock(rows, id);
  const blockIds = new Set(block.map((r) => r.id));
  return { rest: rows.filter((r) => !blockIds.has(r.id)), block };
}

/**
 * Re-insert a block at `index`, re-rooting it at `parentId`/`depth`.
 *
 * Descendants keep their depth *relative* to the root, so reparenting a
 * three-level branch preserves its shape at the new location.
 */
export function insertBlock<T extends TaskLike>(
  rows: FlatRow<T>[],
  block: FlatRow<T>[],
  index: number,
  parentId: string | null,
  depth: number,
): FlatRow<T>[] {
  if (block.length === 0) return rows;
  const rootDepth = block[0]!.depth;
  const delta = depth - rootDepth;
  const rebased = block.map((row, i) => ({
    ...row,
    depth: row.depth + delta,
    // Only the root is reparented; the block's internal links are untouched.
    parentId: i === 0 ? parentId : row.parentId,
  }));
  const at = Math.max(0, Math.min(index, rows.length));
  return [...rows.slice(0, at), ...rebased, ...rows.slice(at)];
}

/**
 * Resolve a drop target id to an index into `rest` - the row list *after* the
 * dragged block has been removed.
 *
 * The caller only ever has an id (the row the pointer is over), never a raw
 * index: an index promised before removal and read after it silently drifts
 * by the length of the removed block whenever the drag moves a row earlier in
 * the list than its target, landing the drop past where the user pointed.
 * Resolving against `rest` itself is what keeps `projectMove` and
 * `applyProjection` reading the same post-removal geometry.
 *
 * `overId === null`, or an id no longer present in `rest` (dropped nowhere in
 * particular, or it was part of the dragged block that was just removed),
 * both mean "append at the end of this scope".
 */
function resolveAt<T extends TaskLike>(rest: FlatRow<T>[], overId: string | null): number {
  if (overId === null) return rest.length;
  const index = rest.findIndex((r) => r.id === overId);
  return index === -1 ? rest.length : index;
}

/**
 * Where a drag would land: the vertical destination decides *between which rows*,
 * the horizontal offset decides *how deeply nested*.
 *
 * Depth is clamped to one level below the row above (you cannot skip a level)
 * and to MAX_DEPTH. Projecting into the dragged task's own subtree is impossible
 * by construction, because that block is removed before the neighbours are read.
 */
export function projectMove<T extends TaskLike>(
  rows: FlatRow<T>[],
  activeId: string,
  overId: string | null,
  offsetX: number,
): Projection {
  const { rest, block } = removeBlock(rows, activeId);
  if (block.length === 0) return { parentId: null, depth: 0, position: 0 };

  const deepestRelative = Math.max(...block.map((row) => row.depth - block[0]!.depth));
  const at = overId === activeId ? Math.min(rows.findIndex((row) => row.id === activeId), rest.length) : resolveAt(rest, overId);
  const above = rest[at - 1] ?? null;
  const below = rest[at] ?? null;

  const dragDepth = block[0]!.depth + Math.round(offsetX / INDENT_WIDTH);
  // You may nest one level under the row above, no deeper; and you must be at
  // least as deep as the row below, or that row would be orphaned mid-list.
  const maxDepth = Math.min(above ? above.depth + 1 : 0, MAX_DEPTH - deepestRelative);
  const minDepth = below ? below.depth : 0;
  const depth = Math.max(minDepth, Math.min(dragDepth, maxDepth));

  // The parent is the nearest row above sitting exactly one level shallower.
  let parentId: string | null = null;
  if (depth > 0) {
    for (let i = at - 1; i >= 0; i--) {
      const row = rest[i]!;
      if (row.depth === depth - 1) {
        parentId = row.id;
        break;
      }
    }
  }

  // Sibling index, counted among rows sharing the projected parent - the flat
  // index would be wrong wherever intervening rows have descendants.
  let position = 0;
  for (let i = 0; i < at; i++) {
    if (rest[i]!.parentId === parentId) position++;
  }

  return { parentId, depth, position };
}

/** Index among the top-level siblings of the slot `projectMove` would pick, whatever depth it projects. */
export function topLevelPosition<T extends TaskLike>(
  rows: FlatRow<T>[], activeId: string, overId: string | null,
): number {
  const { rest } = removeBlock(rows, activeId);
  const at = resolveAt(rest, overId);
  return rest.slice(0, at).filter((row) => row.parentId === null).length;
}

export function projectTaskDrop<T extends TaskLike>(
  rows: FlatRow<T>[], activeId: string, overId: string | null, offsetX: number,
): Projection {
  const activeIndex = rows.findIndex((row) => row.id === activeId);
  const targetIndex = rows.findIndex((row) => row.id === overId);
  const active = rows[activeIndex];
  const target = rows[targetIndex];
  if (active && target && targetIndex > activeIndex &&
      active.depth + Math.round(offsetX / INDENT_WIDTH) > target.depth) {
    const next = rows[targetIndex + 1];
    return projectMove(rows, activeId, next?.id ?? null, offsetX);
  }
  if (active && target && activeId !== overId && targetIndex < activeIndex &&
      target.depth <= active.depth && offsetX >= INDENT_WIDTH) {
    const block = getSubtreeBlock(rows, activeId);
    const deepestRelative = Math.max(...block.map((row) => row.depth - active.depth));
    if (target.depth + 1 + deepestRelative <= MAX_DEPTH) {
      return { parentId: target.id, depth: target.depth + 1, position: 0 };
    }
  }
  return projectMove(rows, activeId, overId, offsetX);
}

export function projectionFitsSubtree<T extends TaskLike>(
  rows: FlatRow<T>[], activeId: string, projection: Projection,
): boolean {
  const block = getSubtreeBlock(rows, activeId);
  if (block.length === 0) return false;
  return block.every((row) => projection.depth + row.depth - block[0]!.depth <= MAX_DEPTH);
}

/** Apply a projection, returning the reordered flat list. @internal Test harness for `projectMove`. */
export function applyProjection<T extends TaskLike>(
  rows: FlatRow<T>[],
  activeId: string,
  overId: string | null,
  offsetX: number,
): { rows: FlatRow<T>[]; projection: Projection } {
  const projection = projectMove(rows, activeId, overId, offsetX);
  const { rest, block } = removeBlock(rows, activeId);
  const at = overId === activeId ? Math.min(rows.findIndex((row) => row.id === activeId), rest.length) : resolveAt(rest, overId);
  return {
    rows: insertBlock(rest, block, at, projection.parentId, projection.depth),
    projection,
  };
}
