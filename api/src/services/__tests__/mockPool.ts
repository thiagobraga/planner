type Query = (...args: unknown[]) => unknown;

const BOOKKEEPING = /^\s*(BEGIN|COMMIT|ROLLBACK|INSERT INTO activity_events)/;

/** What a transaction client does when a test queued nothing for it. */
export function forwardTo(query: Query) {
  return async (...args: unknown[]) => (BOOKKEEPING.test(String(args[0])) ? { rows: [] } : query(...args));
}

/**
 * A pool whose transaction client answers from the same mock as the pool.
 * Transaction control and the activity insert never reach it, so queued
 * results line up with the statements a test is about.
 */
export function mockPool(query: Query) {
  return {
    default: {
      query: (...args: unknown[]) => query(...args),
      connect: async () => ({
        query: forwardTo(query),
        release: () => {},
      }),
    },
  };
}
