import type { Pool, PoolClient } from 'pg';
import pool from '../../db/pool.js';
import { attachFields } from '../customField/attach.js';
import { attachLabels } from '../labelService.js';

/** Everything a task shows as chips. A task sent without them loses its chips on the client. */
export async function attachLabelsAndFields<T extends { id: string }>(items: T[], db: Pool | PoolClient = pool) {
  return attachFields(await attachLabels(items, db), db);
}
