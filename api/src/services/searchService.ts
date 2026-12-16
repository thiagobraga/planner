import pool from "../db/pool.js";
import { AppError } from "../utils/AppError.js";
import type { SearchResults } from "../types/activity.js";

const MAX_PER_TYPE = 50;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 200;

export function validateQuery(q: string): { tooShort: boolean } {
  if (q.length > MAX_QUERY_LENGTH) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Search query is too long",
      statusCode: 400,
      details: [{ field: "q", message: `Query must be at most ${MAX_QUERY_LENGTH} characters` }],
    });
  }
  return { tooShort: q.length < MIN_QUERY_LENGTH };
}

// Pure matcher kept testable in isolation
export function matchesQuery(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function applySearch<T extends { text: string; description?: string | null; updatedAt: string }>(
  entities: T[],
  query: string,
): T[] {
  return entities
    .filter((e) => matchesQuery(e.text, query) || (e.description ? matchesQuery(e.description, query) : false))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_PER_TYPE);
}

export async function searchEntities(userId: string, query: string): Promise<SearchResults> {
  const { tooShort } = validateQuery(query);

  if (tooShort) {
    return { tasks: [], collections: [], labels: [] };
  }

  const pattern = `%${query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

  const [tasksResult, collectionsResult, labelsResult] = await Promise.all([
    pool.query<{ id: string; text: string; description: string | null; updated_at: string; status_name: string | null }>(
      `SELECT t.id, t.title AS text, t.description, t.updated_at, s.name AS status_name
       FROM tasks t
       LEFT JOIN task_statuses s ON s.id = t.status_id
       WHERE (t.user_id = $1 OR t.collection_id IN (SELECT collection_id FROM collaborators WHERE user_id = $1))
         AND (t.title ILIKE $2 OR COALESCE(t.description, '') ILIKE $2)
       ORDER BY t.updated_at DESC
       LIMIT $3`,
      [userId, pattern, MAX_PER_TYPE],
    ),
    pool.query(
      `SELECT id, name AS text, updated_at
       FROM collections
       WHERE (user_id = $1 OR id IN (SELECT collection_id FROM collaborators WHERE user_id = $1))
         AND name ILIKE $2
       ORDER BY updated_at DESC
       LIMIT $3`,
      [userId, pattern, MAX_PER_TYPE],
    ),
    pool.query(
      `SELECT id, name AS text, updated_at
       FROM labels
       WHERE user_id = $1
         AND name ILIKE $2
       ORDER BY updated_at DESC
       LIMIT $3`,
      [userId, pattern, MAX_PER_TYPE],
    ),
  ]);

  return {
    tasks: tasksResult.rows.map((r) => ({
      id: r.id, type: "task", text: r.text, description: r.description, updatedAt: r.updated_at, statusName: r.status_name,
    })),
    collections: (collectionsResult.rows as { id: string; text: string; updated_at: string }[])
      .map((r) => ({ id: r.id, type: "collection" as const, text: r.text, updatedAt: r.updated_at })),
    labels: (labelsResult.rows as { id: string; text: string; updated_at: string }[])
      .map((r) => ({ id: r.id, type: "label" as const, text: r.text, updatedAt: r.updated_at })),
  };
}
