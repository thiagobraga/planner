import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { redisClient } from "../../db/redis.js";
import { withActor } from "../../middleware/requestContext.js";
import { createPersonalToken } from "../apiTokenService.js";
import { getDailyView } from "../dailyService.js";
import { putTaskDocument } from "../documentService.js";
import { editTaskDocumentBlocks } from "../document/editBlocks.js";
import { evaluateTaskFilter } from "../filterService.js";
import { createCustomField } from "../customFieldService.js";
import { setTaskFields } from "../customField/values.js";
import { validateFieldValue } from "../customField/validate.js";
import { batchCreateTasks } from "../task/batch.js";
import { claimTask, releaseTaskClaim } from "../task/claim.js";
import { getTaskDetail } from "../task/detail.js";
import { postponeRecurringTask } from "../task/postpone.js";
import { completeTask, reopenTask, reorganizeTasks, updateTask } from "../taskService.js";
import { getCollectionView, getInboxView } from "../viewService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const { state } = h;
const FIELDS = [{ name: "Branch", value: "feat/x" }, { name: "PR", value: "649", href: "https://github.com/a/b/pull/649", display: "649" }];
const now = new Date("2026-12-01T12:00:00Z");
let taskId: string;
let userId: string;
let collectionId: string;

beforeAll(async () => { await redisClient.connect(); });
afterAll(async () => { await redisClient.quit(); });

beforeEach(async () => {
  ({ userId, collectionId } = state.owner);
  await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId]);
  taskId = (await h.addTask(userId, collectionId)).id;
  await pool.query("UPDATE tasks SET due_date = '2026-12-01' WHERE id = $1", [taskId]);
  await addValues(taskId);
});

async function addValues(id: string) {
  const { rows } = await pool.query("SELECT id FROM custom_fields WHERE collection_id = $1 ORDER BY name", [collectionId]);
  const ids = rows.length > 0 ? rows.map((row) => row.id as string) : [
    (await createCustomField(userId, { name: "Branch", collectionId })).id,
    (await createCustomField(userId, { name: "PR", collectionId, linkTemplate: "https://github.com/a/b/pull/{value}" })).id,
  ];
  await setTaskFields(id, userId, [validateFieldValue(ids[1], { value: "649" }), validateFieldValue(ids[0], { value: "feat/x" })]);
  state.events = [];
}

const mine = <T extends { id: string }>(tasks: T[]) => tasks.find((task) => task.id === taskId);
const repeat = () => pool.query("UPDATE tasks SET recurrence_rule = $2 WHERE id = $1", [taskId, JSON.stringify({ type: "daily", interval: 1 })]);

describe("custom fields come with the task", () => {
  it.each<[string, () => Promise<unknown>]>([
    ["collection view", async () => mine((await getCollectionView(userId, collectionId, now)).tasks)],
    ["collection board", async () => mine((await getCollectionView(userId, collectionId, now, { columns: { groupBy: "priority", limits: {} } })).tasks)],
    ["inbox view", async () => {
      await pool.query("UPDATE collections SET is_inbox = true WHERE id = $1", [collectionId]);
      return mine((await getInboxView(userId, now)).tasks);
    }],
    ["Daily", async () => mine((await getDailyView(userId, "2026-12-01", "2026-12-01", now)).days[0].tasks)],
    ["Daily, overdue", async () => mine((await getDailyView(userId, "2026-12-03", "2026-12-03", new Date("2026-12-03T12:00:00Z"))).overdue)],
    ["filter results", async () => mine(await evaluateTaskFilter(userId, { type: "text", value: "Ship" }, "2026-12-01"))],
    ["task detail", async () => (await getTaskDetail(taskId, userId)).task],
    ["update", () => updateTask(taskId, userId, { title: "Renamed" })],
    ["update without changes", () => updateTask(taskId, userId, {})],
    ["complete", () => completeTask(taskId, userId)],
    ["reopen", () => reopenTask(taskId, userId)],
    ["postpone", async () => { await repeat(); return postponeRecurringTask(taskId, userId, "2026-12-01", now); }],
    ["repeated batch", async () => {
      const batch = { idempotencyKey: taskId, collectionId, tasks: [{ title: "Batched" }] };
      const created = (await batchCreateTasks(userId, batch)).tasks[0];
      await addValues(created.id);
      return (await batchCreateTasks(userId, batch)).tasks[0];
    }],
  ])("in the %s", async (_where, read) => {
    expect(await read()).toMatchObject({ fields: FIELDS });
  });

  const asAgent = async <T>(work: () => Promise<T>) => {
    const { token } = await createPersonalToken(userId, { name: "Agent", scopes: ["read", "write"], expiresInDays: 30 });
    return withActor({ type: "token", credentialId: token.id, label: token.name }, work);
  };
  const paragraph = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };

  it.each<[string, () => Promise<unknown>]>([
    ["updating", () => updateTask(taskId, userId, { priority: 1 })],
    ["completing", () => completeTask(taskId, userId)],
    ["reopening", () => reopenTask(taskId, userId)],
    ["reorganizing", () => reorganizeTasks(userId, [{ taskId, dueDate: "2026-12-05" }])],
    ["postponing", async () => { await repeat(); await postponeRecurringTask(taskId, userId, "2026-12-01", now); }],
    ["saving its document", () => putTaskDocument(taskId, userId, { content: paragraph, baseRevision: 0 })],
    ["editing its document", () => editTaskDocumentBlocks(taskId, userId, { baseRevision: 0, operation: { kind: "append_block", block: paragraph.content[0] } })],
    ["claiming", () => asAgent(() => claimTask(taskId, userId))],
    ["releasing", () => asAgent(async () => { await claimTask(taskId, userId); state.events = []; await releaseTaskClaim(taskId, userId); })],
  ])("in the event sent after %s", async (_what, change) => {
    await change();
    await expect.poll(() => h.eventsFor(taskId).at(-1)?.payload).toMatchObject({ id: taskId, fields: FIELDS });
  });
});
