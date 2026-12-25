import pool from "../db/pool.js";
import { migrate } from "../db/migrate.js";

/**
 * Brings the test database up to the checked-out code. A merge that adds a
 * migration otherwise leaves it behind until the API container restarts.
 */
export default async function globalSetup(): Promise<void> {
  try {
    await pool.query("SELECT 1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.warn(`[tests] no database, so integration tests will fail: ${code ?? message}`);
    return;
  }
  await migrate();
}
