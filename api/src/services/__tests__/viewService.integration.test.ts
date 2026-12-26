import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { createLabel } from "../labelService.js";
import { updatePreferences } from "../preferencesService.js";
import { createStatus } from "../statusService.js";
import { createTask } from "../taskService.js";
import { getCollectionView, getInboxView } from "../viewService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;

async function seed(collectionId: string) {
  const label = await createLabel(userId(), { name: "bug", color: "#c98079" });
  const add = (title: string, input: { type?: "note"; labelIds?: string[] } = {}) =>
    createTask(userId(), { title, collectionId, ...input });
  const done = await add("done");
  const open = await add("open", { labelIds: [label.id] });
  const note = await add("note", { type: "note" });
  await pool.query("UPDATE tasks SET is_completed = true, priority = 4 WHERE id = $1", [done.id]);
  await pool.query("UPDATE tasks SET priority = 1 WHERE id = $1", [open.id]);
  return { done, open, note, label };
}

async function inbox() {
  const id = await h.addCollection(userId(), "Inbox");
  await pool.query("UPDATE collections SET is_inbox = true WHERE id = $1", [id]);
  return id;
}

const views = [
  ["inbox", async () => ({ collectionId: await inbox(), read: () => getInboxView(userId()) })],
  ["collection", async () => {
    const collectionId = h.state.owner.collectionId;
    return { collectionId, read: () => getCollectionView(userId(), collectionId) };
  }],
] as const;

describe.each(views)("%s view", (_name, arrange) => {
  it("keeps manual order with completed rows interleaved, labels attached", async () => {
    const { collectionId, read } = await arrange();
    const { label } = await seed(collectionId);

    const view = await read();

    expect(view.tasks.map((t) => t.title)).toEqual(["done", "open", "note"]);
    expect(view.tasks[1].labels).toEqual([expect.objectContaining({ id: label.id, name: "bug" })]);
    expect(view.tasks[0].labels).toEqual([]);
  });

  it("honours hiding completed tasks and notes", async () => {
    const { collectionId, read } = await arrange();
    await seed(collectionId);
    await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId()]);
    await updatePreferences(userId(), { hideCompletedTasks: true, showNotes: false });

    expect((await read()).tasks.map((t) => t.title)).toEqual(["open"]);
  });
});

describe("view boards and access", () => {
  it("returns statuses, the completion status and board positions", async () => {
    const collectionId = await inbox();
    const status = await createStatus(collectionId, userId(), { name: "Todo" });
    const task = await createTask(userId(), { title: "A", collectionId });
    await pool.query(
      `INSERT INTO task_order (user_id, task_id, scope_type, scope_id, position)
       VALUES ($1, $2, 'status', $3, 2000), ($1, $2, 'priority', '4', 500)`,
      [userId(), task.id, status.id],
    );

    const view = await getInboxView(userId());

    expect(view.statuses).toEqual([expect.objectContaining({ id: status.id, name: "Todo" })]);
    expect(view.completionStatusId).toBe(status.id);
    expect(view.boardOrder).toEqual({ status: { [task.id]: 2000 }, priority: { [task.id]: 500 } });
  });

  it("is empty without an inbox and hides other users' collections", async () => {
    await expect(getInboxView(userId())).resolves.toMatchObject({ tasks: [], sections: [], statuses: [] });
    await expect(getCollectionView(h.state.stranger.userId, h.state.owner.collectionId))
      .rejects.toMatchObject({ statusCode: 404 });
  });
});
