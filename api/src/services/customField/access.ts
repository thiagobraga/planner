import type { Pool, PoolClient } from "pg";
import type { CustomField } from "../../contracts/customField.js";
import pool from "../../db/pool.js";
import type { CustomFieldRow, CustomFieldScope } from "../../types/customField.js";
import { AppError } from "../../utils/AppError.js";
import { UUID_RE } from "../document/schema.js";

type Db = Pool | PoolClient;

/** Fields the user in `$1` may use: their own and those of every collection they are in. */
export const USABLE_FIELD = `(f.user_id = $1 OR f.collection_id IN (
  SELECT id FROM collections WHERE user_id = $1
  UNION
  SELECT collection_id FROM collaborators WHERE user_id = $1))`;

export function fieldNotFound(): AppError {
  return new AppError({ code: "NOT_FOUND", message: "Custom field not found", statusCode: 404 });
}

export function formatCustomField(row: CustomFieldRow): CustomField {
  return {
    id: row.id,
    userId: row.user_id,
    collectionId: row.collection_id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    linkTemplate: row.link_template,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getUsableField(
  fieldId: string,
  userId: string,
  db: Db = pool,
  lock: "" | "FOR NO KEY UPDATE OF f" | "FOR UPDATE OF f" = "",
): Promise<CustomFieldRow> {
  if (!UUID_RE.test(fieldId)) throw fieldNotFound();
  const { rows } = await db.query<CustomFieldRow>(
    `SELECT f.* FROM custom_fields f WHERE f.id = $2 AND ${USABLE_FIELD} ${lock}`,
    [userId, fieldId],
  );
  if (!rows[0]) throw fieldNotFound();
  return rows[0];
}

export function scopeOf(row: Pick<CustomFieldRow, "user_id" | "collection_id">): CustomFieldScope {
  return row.user_id !== null
    ? { column: "user_id", id: row.user_id }
    : { column: "collection_id", id: row.collection_id! };
}

/** Makes name and limit checks on a scope hold until the transaction ends. */
export async function lockScope(client: PoolClient, scope: CustomFieldScope): Promise<void> {
  const table = scope.column === "user_id" ? "users" : "collections";
  const { rows } = await client.query(`SELECT id FROM ${table} WHERE id = $1 FOR NO KEY UPDATE`, [scope.id]);
  if (rows.length === 0) throw new AppError({ code: "NOT_FOUND", message: "Collection not found", statusCode: 404 });
}

export async function isNameTaken(client: PoolClient, scope: CustomFieldScope, name: string, exceptId: string | null = null): Promise<boolean> {
  const { rows } = await client.query(
    `SELECT 1 FROM custom_fields WHERE ${scope.column} = $1 AND LOWER(name) = LOWER($2) AND id IS DISTINCT FROM $3::uuid`,
    [scope.id, name, exceptId],
  );
  return rows.length > 0;
}
