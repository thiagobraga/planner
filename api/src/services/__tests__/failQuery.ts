import type { PoolClient } from "pg";
import { vi } from "vitest";
import pool from "../../db/pool.js";

/** Makes the next transaction client fail on the first statement matching `pattern`. */
export async function failNextTransactionOn(pattern: RegExp) {
  const client: PoolClient = await pool.connect();
  const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;
  const spy = vi.spyOn(client, "query").mockImplementation((async (...args: unknown[]) => {
    if (pattern.test(String(args[0]))) throw new Error("injected failure");
    return query(...args);
  }) as never);
  const release = client.release.bind(client);
  client.release = () => {
    spy.mockRestore();
    client.release = release;
    release();
  };
  const connect = pool.connect.bind(pool) as (callback?: unknown) => unknown;
  // pool.query() connects with a callback; only the service's own transaction gets the failing client.
  const connectSpy = vi.spyOn(pool, "connect").mockImplementation(((callback?: unknown) => {
    if (callback) return connect(callback);
    connectSpy.mockRestore();
    return Promise.resolve(client);
  }) as never);
}
