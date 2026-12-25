import pg from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { DATABASE_URL } from "../../config.js";
import { migrate } from "../migrate.js";

const LOCK = "hashtext('schema_migrations')";
const other = new pg.Client({ connectionString: DATABASE_URL });

beforeAll(() => other.connect());
afterAll(() => other.end());

it("waits for a migration already running on the same database", async () => {
  await other.query(`SELECT pg_advisory_lock(${LOCK})`);
  const finished = vi.fn();
  const run = migrate().then(finished);

  await vi.waitFor(async () => {
    const waiting = await other.query("SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted");
    expect(waiting.rowCount).toBeGreaterThan(0);
  });
  expect(finished).not.toHaveBeenCalled();

  await other.query(`SELECT pg_advisory_unlock(${LOCK})`);
  await run;
  expect(finished).toHaveBeenCalledOnce();
});
