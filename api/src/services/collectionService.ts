import { v4 as uuidv4 } from 'uuid';
import pool from '../db/pool.js';
import { AppError } from '../utils/AppError.js';
import { validate } from '../utils/validate.js';
import { validateColor } from '../utils/color.js';
import { keepFieldsUsedElsewhere, lockCollectionTree } from './customField/keep.js';
import { runMutation } from './mutationRunner.js';
import { createDefaultStatuses } from './status/defaults.js';
import type { CollectionRow, CreateCollectionInput, UpdateCollectionInput } from '../types/collections.js';
import type { ValidationError } from '../types/validation.js';

function formatCollection(row: CollectionRow) {
  return {
    id: row.id,
    userId: row.user_id,
    parentId: row.parent_id,
    name: row.name,
    color: row.color,
    isInbox: row.is_inbox,
    isArchived: row.is_archived,
    orderValue: row.order_value,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function verifyCollectionOwnership(collectionId: string, userId: string): Promise<CollectionRow> {
  const result = await pool.query(`SELECT * FROM collections WHERE id = $1 AND user_id = $2`, [
    collectionId,
    userId,
  ]);

  if (result.rows.length === 0) {
    throw new AppError({
      code: 'NOT_FOUND',
      message: 'Collection not found',
      statusCode: 404,
    });
  }

  return result.rows[0] as CollectionRow;
}

async function getCollectionDepth(collectionId: string): Promise<number> {
  const result = await pool.query(
    `WITH RECURSIVE ancestors AS (
       SELECT id, parent_id, 1 AS depth FROM collections WHERE id = $1
       UNION ALL
       SELECT p.id, p.parent_id, a.depth + 1
       FROM collections p
       INNER JOIN ancestors a ON p.id = a.parent_id
     )
     SELECT MAX(depth) AS max_depth FROM ancestors`,
    [collectionId],
  );
  return (result.rows[0]?.max_depth ?? 1) as number;
}

/** Levels in the subtree rooted here; 1 for a leaf. */
async function getSubtreeHeight(collectionId: string): Promise<number> {
  const result = await pool.query(
    `WITH RECURSIVE subtree AS (
       SELECT id, 1 AS level FROM collections WHERE id = $1
       UNION ALL
       SELECT c.id, s.level + 1 FROM collections c INNER JOIN subtree s ON c.parent_id = s.id
     )
     SELECT MAX(level) AS height FROM subtree`,
    [collectionId],
  );
  return Number(result.rows[0]?.height ?? 1);
}

/** Everything that deleting this collection would take with it. */
export async function describeCollectionDeletion(collectionId: string, userId: string) {
  const collection = await verifyCollectionOwnership(collectionId, userId);
  const result = await pool.query(
    `WITH RECURSIVE subtree AS (
       SELECT id FROM collections WHERE id = $1
       UNION ALL
       SELECT c.id FROM collections c INNER JOIN subtree s ON c.parent_id = s.id
     )
     SELECT (SELECT COUNT(*) - 1 FROM subtree)::int AS subcollections,
            (SELECT COUNT(*) FROM tasks WHERE collection_id IN (SELECT id FROM subtree))::int AS tasks,
            (SELECT COUNT(*) FROM sections WHERE collection_id IN (SELECT id FROM subtree))::int AS sections,
            (SELECT COUNT(*) FROM collaborators WHERE collection_id IN (SELECT id FROM subtree))::int AS collaborators,
            (SELECT COUNT(*) FROM custom_fields f WHERE f.collection_id IN (SELECT id FROM subtree) AND NOT EXISTS (
               SELECT 1 FROM task_field_values v INNER JOIN tasks t ON t.id = v.task_id
               WHERE v.field_id = f.id AND t.collection_id NOT IN (SELECT id FROM subtree)))::int AS "customFields"`,
    [collectionId],
  );
  const counts = result.rows[0] as { subcollections: number; tasks: number; sections: number; collaborators: number; customFields: number };
  return { name: collection.name, ...counts };
}

// True if candidateId equals targetId or is one of its descendants - used to block
// reparenting cycles (a collection cannot be moved under itself or its own subtree).
async function isSelfOrDescendant(candidateId: string, targetId: string): Promise<boolean> {
  const result = await pool.query(
    `WITH RECURSIVE subtree AS (
       SELECT id FROM collections WHERE id = $1
       UNION ALL
       SELECT p.id FROM collections p INNER JOIN subtree s ON p.parent_id = s.id
     )
     SELECT 1 FROM subtree WHERE id = $2 LIMIT 1`,
    [targetId, candidateId],
  );
  return result.rows.length > 0;
}

// Reparenting guard: the new parent must be owned by the caller, must not be the
// collection itself or one of its descendants, and must leave room under the depth cap.
// A null parent moves the collection to the root and needs no check.
async function assertValidParent(parentId: string | null, collectionId: string, userId: string): Promise<void> {
  if (parentId === null) return;

  const parent = await verifyCollectionOwnership(parentId, userId);
  if (parent.is_inbox) {
    throw new AppError({ code: 'VALIDATION_ERROR', message: 'Inbox cannot contain collections', statusCode: 400 });
  }
  if (await isSelfOrDescendant(parentId, collectionId)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Cannot move a collection under its own descendant',
      statusCode: 400,
    });
  }
  // The whole subtree moves, so its height counts against the cap too.
  if ((await getCollectionDepth(parentId)) + (await getSubtreeHeight(collectionId)) > 4) {
    throw new AppError({
      code: 'MAX_DEPTH_EXCEEDED',
      message: 'Maximum collection nesting depth of 4 exceeded',
      statusCode: 400,
    });
  }
}

export async function listCollections(userId: string) {
  const result = await pool.query(
    `SELECT p.* FROM collections p
     WHERE p.user_id = $1
        OR p.id IN (SELECT collection_id FROM collaborators WHERE user_id = $1)
     ORDER BY p.order_value ASC, p.created_at ASC`,
    [userId],
  );

  return result.rows.map((row) => formatCollection(row as CollectionRow));
}

const MAX_BOARD_VIEW_MODES = 200;

function duplicateNameError() {
  return new AppError({
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    statusCode: 400,
    details: [{ field: 'name', message: 'A collection with this name already exists at this level' }],
  });
}

async function assertUsableParent(parentId: string | null, userId: string) {
  if (parentId === null) return;
  const parent = await verifyCollectionOwnership(parentId, userId);
  if (parent.is_inbox) {
    throw new AppError({ code: 'VALIDATION_ERROR', message: 'Inbox cannot contain collections', statusCode: 400 });
  }
  if ((await getCollectionDepth(parentId)) >= 4) {
    throw new AppError({
      code: 'MAX_DEPTH_EXCEEDED',
      message: 'Maximum collection nesting depth of 4 exceeded',
      statusCode: 400,
    });
  }
}

export async function createCollection(userId: string, input: CreateCollectionInput) {
  const errors: ValidationError[] = [];

  if (!input.name || input.name.length === 0 || input.name.length > 120) {
    errors.push({ field: 'name', message: 'Name must be between 1 and 120 characters' });
  }

  if (input.view !== undefined && input.view !== 'list' && input.view !== 'kanban') {
    errors.push({ field: 'view', message: 'View must be list or kanban' });
  }

  validate(errors);
  const color = validateColor(input.color);

  // Check unique name per parent (siblings only - the same name is fine under a different parent)
  const duplicateCheck = await pool.query(
    `SELECT id FROM collections WHERE user_id = $1 AND parent_id IS NOT DISTINCT FROM $2 AND LOWER(name) = LOWER($3)`,
    [userId, input.parentId ?? null, input.name],
  );

  if (duplicateCheck.rows.length > 0) throw duplicateNameError();

  await assertUsableParent(input.parentId ?? null, userId);

  const id = uuidv4();
  return runMutation(async (tx) => {
    let result;
    try {
      result = await tx.client.query(
        `INSERT INTO collections (id, user_id, parent_id, name, color)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [id, userId, input.parentId ?? null, input.name, color],
      );
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw duplicateNameError();
      throw err;
    }
    await createDefaultStatuses(tx.client, id, userId);
    const created = formatCollection(result.rows[0] as CollectionRow);
    if (input.view !== undefined) {
      const mode = input.view === 'kanban'
        ? { layout: 'columns', style: 'cards', groupBy: 'status' }
        : { layout: 'list', style: 'notebook', groupBy: 'status' };
      const preferences = await tx.client.query(
        `SELECT board_view_modes FROM preferences WHERE user_id = $1 FOR UPDATE`,
        [userId],
      );
      if (preferences.rowCount === 0) {
        throw new AppError({ code: 'NOT_FOUND', message: 'Preferences not found', statusCode: 404 });
      }
      const modes = { ...(preferences.rows[0].board_view_modes ?? {}), [id]: mode };
      if (Object.keys(modes).length > MAX_BOARD_VIEW_MODES) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: 'Too many saved collection views. Remove unused collections first.',
          statusCode: 400,
        });
      }
      await tx.client.query(`UPDATE preferences SET board_view_modes = $2::jsonb WHERE user_id = $1`, [
        userId,
        JSON.stringify(modes),
      ]);
      tx.emit({ entityType: 'preferences', eventType: 'updated', entityId: userId, userId });
    }
    await tx.recordActivity({
      userId, collectionId: id, entityType: 'collection', entityId: id, eventType: 'collection_created',
      afterData: { title: created.name, name: created.name, parentId: created.parentId, ...(input.view ? { view: input.view } : {}) },
    });
    tx.emit({ entityType: 'collection', eventType: 'created', entityId: id, userId, collectionId: id, payload: created });
    return created;
  });
}

export async function updateCollection(collectionId: string, userId: string, input: UpdateCollectionInput) {
  const collection = await verifyCollectionOwnership(collectionId, userId);

  if (collection.is_inbox && input.parentId !== undefined && input.parentId !== null) {
    throw new AppError({ code: 'INBOX_PROTECTED', message: 'Inbox collection cannot be moved', statusCode: 400 });
  }

  if (collection.is_inbox && input.name !== undefined) {
    throw new AppError({
      code: 'INBOX_PROTECTED',
      message: 'Inbox collection cannot be renamed',
      statusCode: 400,
    });
  }

  const errors: ValidationError[] = [];

  if (input.name !== undefined) {
    if (input.name.length === 0 || input.name.length > 120) {
      errors.push({ field: 'name', message: 'Name must be between 1 and 120 characters' });
    }
  }

  validate(errors);

  if (input.color !== undefined) {
    validateColor(input.color);
  }

  // A reparent onto itself is invalid regardless of name - check before the
  // duplicate-name lookup so it doesn't waste a query scoping to a bogus parent.
  if (input.parentId !== undefined && input.parentId !== null && input.parentId === collectionId) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'A collection cannot be its own parent',
      statusCode: 400,
    });
  }

  // Check unique name per parent (exclude self). Renaming or reparenting can both
  // create a sibling collision, so either input triggers the check against the
  // effective (possibly unchanged) parent and name.
  if (input.name !== undefined || input.parentId !== undefined) {
    const effectiveParentId = input.parentId !== undefined ? input.parentId : collection.parent_id;
    const effectiveName = input.name !== undefined ? input.name : collection.name;
    const duplicateCheck = await pool.query(
      `SELECT id FROM collections WHERE user_id = $1 AND parent_id IS NOT DISTINCT FROM $2 AND LOWER(name) = LOWER($3) AND id != $4`,
      [userId, effectiveParentId, effectiveName, collectionId],
    );

    if (duplicateCheck.rows.length > 0) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        statusCode: 400,
        details: [{ field: 'name', message: 'A collection with this name already exists at this level' }],
      });
    }
  }

  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.name !== undefined) {
    setClauses.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }

  if (input.color !== undefined) {
    setClauses.push(`color = $${paramIndex++}`);
    values.push(input.color);
  }

  if (input.parentId !== undefined) {
    await assertValidParent(input.parentId, collectionId, userId);
    setClauses.push(`parent_id = $${paramIndex++}`);
    values.push(input.parentId);
  }

  if (input.orderValue !== undefined) {
    setClauses.push(`order_value = $${paramIndex++}`);
    values.push(input.orderValue);
  }

  if (setClauses.length === 0) {
    return formatCollection(collection);
  }

  setClauses.push(`updated_at = NOW()`);
  values.push(collectionId);

  const query = `UPDATE collections SET ${setClauses.join(', ')} WHERE id = $${paramIndex} RETURNING *`;
  return runMutation(async (tx) => {
    const result = await tx.client.query(query, values);
    const updated = formatCollection(result.rows[0] as CollectionRow);
    await tx.recordActivity({
      userId, collectionId, entityType: 'collection', entityId: collectionId, eventType: 'collection_updated',
      beforeData: { name: collection.name, parentId: collection.parent_id, color: collection.color },
      afterData: { title: updated.name, changes: input },
    });
    tx.emit({ entityType: 'collection', eventType: 'updated', entityId: updated.id, userId, collectionId, payload: updated });
    return updated;
  });
}

export async function deleteCollection(collectionId: string, userId: string): Promise<{ success: true }> {
  const collection = await verifyCollectionOwnership(collectionId, userId);

  if (collection.is_inbox) {
    throw new AppError({
      code: 'INBOX_PROTECTED',
      message: 'Inbox collection cannot be deleted',
      statusCode: 400,
    });
  }

  await runMutation(async (tx) => {
    const subtree = await lockCollectionTree(tx.client, [collectionId]);
    // Nested collections and sections cascade via FK, but tasks go first: see keepFieldsUsedElsewhere.
    await tx.client.query(`DELETE FROM tasks WHERE collection_id = ANY($1::uuid[])`, [subtree]);
    await keepFieldsUsedElsewhere(tx, subtree, userId);
    await tx.client.query(`DELETE FROM sections WHERE collection_id = $1`, [collectionId]);
    await tx.client.query(`DELETE FROM collections WHERE id = $1`, [collectionId]);

    // No collectionId: the row it would point at is gone.
    await tx.recordActivity({
      userId, collectionId: null, entityType: 'collection', entityId: collectionId, eventType: 'collection_deleted',
      beforeData: { title: collection.name, parentId: collection.parent_id },
    });
    tx.emit({ entityType: 'collection', eventType: 'deleted', entityId: collectionId, userId, collectionId });
  });
  return { success: true };
}

export async function archiveCollection(collectionId: string, userId: string) {
  const collection = await verifyCollectionOwnership(collectionId, userId);

  if (collection.is_inbox) {
    throw new AppError({
      code: 'INBOX_PROTECTED',
      message: 'Inbox collection cannot be archived',
      statusCode: 400,
    });
  }

  return runMutation(async (tx) => {
    const result = await tx.client.query(
      `UPDATE collections SET is_archived = true, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [collectionId],
    );
    const archived = formatCollection(result.rows[0] as CollectionRow);
    await tx.recordActivity({
      userId, collectionId, entityType: 'collection', entityId: collectionId, eventType: 'collection_archived',
      afterData: { title: archived.name },
    });
    tx.emit({ entityType: 'collection', eventType: 'updated', entityId: archived.id, userId, collectionId, payload: archived });
    return archived;
  });
}
