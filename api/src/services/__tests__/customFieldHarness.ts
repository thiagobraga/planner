import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import pool from "../../db/pool.js";
import { redisClient, redisPubClient } from "../../db/redis.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";
import type { SyncEvent } from "../../contracts/sync.js";
import type { TaskFieldChange } from "../../types/customField.js";
import { validateFieldValue } from "../customField/validate.js";
import { createTask } from "../taskService.js";

type Person = Awaited<ReturnType<typeof createTestUserWithCollection>>;

/** The field's only value from now on, or none. */
export const onlyValue = (fieldId: string, input: { value?: unknown; url?: unknown } | null): TaskFieldChange =>
  ({ kind: "replace", fieldId, values: input ? [validateFieldValue(input)] : [] });

/** An owner sharing a collection with a member, plus a stranger, on the real database. */
export function customFieldHarness() {
  const state = { owner: {} as Person, member: {} as Person, stranger: {} as Person, events: [] as SyncEvent[] };
  const subscriber = redisClient.duplicate();
  const record = (message: string) => { state.events.push(JSON.parse(message) as SyncEvent); };

  beforeAll(async () => {
    await Promise.all([redisPubClient.connect(), subscriber.connect()]);
    await subscriber.subscribe(["sync", "sync:collection-members"], record);
  });
  afterAll(async () => {
    await Promise.all([subscriber.quit(), redisPubClient.quit()]);
  });
  beforeEach(async () => {
    state.owner = await createTestUserWithCollection();
    state.member = await createTestUserWithCollection();
    state.stranger = await createTestUserWithCollection();
    await share(state.owner.collectionId, state.member.userId);
    state.events = [];
  });
  afterEach(async () => {
    // One at a time: these users share collections and tasks, so parallel cascades can deadlock.
    for (const user of [state.owner, state.member, state.stranger]) await user.cleanup();
  });

  async function share(collectionId: string, userId: string) {
    await pool.query("INSERT INTO collaborators (collection_id, user_id) VALUES ($1, $2)", [collectionId, userId]);
  }

  async function addCollection(userId: string, name: string, parentId: string | null = null) {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO collections (user_id, name, color, parent_id) VALUES ($1, $2, '#c9483b', $3) RETURNING id",
      [userId, name, parentId],
    );
    return rows[0].id;
  }

  const addTask = (userId: string, collectionId: string, title = "Ship it") => createTask(userId, { title, collectionId });

  async function activityFor(entityId: string) {
    const { rows } = await pool.query(
      "SELECT event_type, user_id, collection_id, before_data, after_data FROM activity_events WHERE entity_id = $1 ORDER BY created_at",
      [entityId],
    );
    return rows;
  }

  const eventsFor = (entityId: string) => state.events.filter((event) => event.entityId === entityId);

  return { state, share, addCollection, addTask, activityFor, eventsFor };
}
