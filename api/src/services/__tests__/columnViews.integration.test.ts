import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import pool from "../../db/pool.js";
import { createTask } from "../taskService.js";
import { getCollectionView, getInboxView } from "../viewService.js";
import { getDailyView } from "../dailyService.js";
import { parseColumnRequest } from "../columnViews.js";

let userId: string;
let collectionId: string;
const NOW = new Date("2026-12-13T12:00:00Z");

const add = (title: string, orderValue: number, extra: Record<string, unknown> = {}) =>
  createTask(userId, { title, collectionId, orderValue, ...extra });

const titles = (tasks: { title: string }[]) => tasks.map((task) => task.title);

describe("column limits on views (real PostgreSQL)", () => {
  beforeEach(async () => {
    userId = crypto.randomUUID();
    collectionId = crypto.randomUUID();
    await pool.query(`INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')`, [
      userId,
      `columns-${userId}@example.com`,
    ]);
    await pool.query(`INSERT INTO collections (id, user_id, name, color) VALUES ($1, $2, 'Work', '#c9483b')`, [
      collectionId,
      userId,
    ]);
  });

  afterEach(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
  });

  it("cuts a collection column and reports the full total", async () => {
    const first = await add("A", 0);
    await add("B", 1000);
    await add("C", 2000);
    await add("A child", 9000, { parentTaskId: first.id });

    const view = await getCollectionView(userId, collectionId, NOW, {
      columns: { groupBy: "section", limits: { "section:none": 2 } },
    });

    expect(titles(view.tasks).sort()).toEqual(["A", "A child", "B"]);
    expect(view.columnTotals).toEqual({ "section:none": 3 });
  });

  it("leaves the collection response as it was without a column request", async () => {
    for (let i = 0; i < 12; i++) await add(`T${i}`, i * 1000);

    const view = await getCollectionView(userId, collectionId, NOW);

    expect(view.tasks).toHaveLength(12);
    expect(view).not.toHaveProperty("columnTotals");
  });

  it("cuts Migrate newest date first, the order the board shows", async () => {
    await add("old", 0, { dueDate: "2026-12-01" });
    await add("recent", 1000, { dueDate: "2026-12-12" });
    await add("today 1", 0, { dueDate: "2026-12-13" });
    await add("today 2", 1000, { dueDate: "2026-12-13" });
    const done = await add("done overdue", 0, { dueDate: "2026-12-12" });
    await pool.query(`UPDATE tasks SET is_completed = true WHERE id = $1`, [done.id]);

    const view = await getDailyView(userId, "2026-12-13", "2026-12-14", NOW, {
      columns: { groupBy: "day", limits: { migrate: 1, "day:2026-12-13": 1 } },
    });

    expect(titles(view.overdue).sort()).toEqual(["done overdue", "recent"]);
    expect(titles(view.days[0].tasks)).toEqual(["today 1"]);
    expect(view.columnTotals).toEqual({ migrate: 2, "day:2026-12-13": 2 });
  });

  it("gives each board card its leaf progress, completed and nested leaves included", async () => {
    const card = await add("Card", 0);
    const done = await add("done leaf", 1000, { parentTaskId: card.id });
    const branch = await add("branch", 2000, { parentTaskId: card.id });
    const nestedDone = await add("nested done", 3000, { parentTaskId: branch.id });
    await add("nested open", 4000, { parentTaskId: branch.id });
    await add("a note", 5000, { parentTaskId: card.id, type: "note" });
    await add("Lone card", 6000);
    await pool.query(`UPDATE tasks SET is_completed = true WHERE id = ANY($1::uuid[])`, [[done.id, nestedDone.id]]);

    const board = await getCollectionView(userId, collectionId, NOW, { columns: { groupBy: "section", limits: {} } });
    const list = await getCollectionView(userId, collectionId, NOW);

    const row = (title: string) => board.tasks.find((task) => task.title === title);
    expect(row("Card")).toMatchObject({ progress: { done: 2, total: 3 } });
    expect(row("Lone card")).toMatchObject({ progress: { done: 0, total: 0 } });
    expect(list.tasks[0]).not.toHaveProperty("progress");

    await pool.query(`UPDATE collections SET is_inbox = true WHERE id = $1`, [collectionId]);
    const inbox = await getInboxView(userId, NOW, { columns: { groupBy: "section", limits: {} } });
    expect(inbox.tasks.find((task) => task.title === "Card")).toMatchObject({ progress: { done: 2, total: 3 } });
  });

  it("sends board positions for the returned tasks only, in the dragged order and with their labels", async () => {
    const statusId = crypto.randomUUID();
    const labelId = crypto.randomUUID();
    await pool.query(`INSERT INTO task_statuses (id, collection_id, name) VALUES ($1, $2, 'Doing')`, [statusId, collectionId]);
    await pool.query(`INSERT INTO labels (id, user_id, name, color) VALUES ($1, $2, 'api', '#5b8c5a')`, [labelId, userId]);
    // Positions run against orderValue, so losing them would return T0 to T9 instead of T11 to T2.
    for (let i = 0; i < 12; i++) {
      const { id } = await add(`T${i}`, i * 1000);
      await pool.query(`UPDATE tasks SET status_id = $1, priority = 2 WHERE id = $2`, [statusId, id]);
      await pool.query(`INSERT INTO task_labels (task_id, label_id) VALUES ($1, $2)`, [id, labelId]);
      await pool.query(
        `INSERT INTO task_order (user_id, task_id, scope_type, scope_id, position)
         VALUES ($1, $2, 'status', $3, $4), ($1, $2, 'priority', '2', $4)
         ON CONFLICT (task_id, scope_type, scope_id) DO UPDATE SET position = EXCLUDED.position`,
        [userId, id, statusId, 12 - i],
      );
    }
    const dragged = ["T11", "T10", "T9", "T8", "T7", "T6", "T5", "T4", "T3", "T2"];

    const views = [];
    for (const groupBy of ["status", "priority"] as const) {
      views.push(await getCollectionView(userId, collectionId, NOW, { columns: { groupBy, limits: {} } }));
    }
    await pool.query(`UPDATE collections SET is_inbox = true WHERE id = $1`, [collectionId]);
    for (const groupBy of ["status", "priority"] as const) {
      views.push(await getInboxView(userId, NOW, { columns: { groupBy, limits: {} } }));
    }

    for (const { tasks, boardOrder } of views) {
      const returned = tasks.map((task) => task.id).sort();
      expect(Object.keys(boardOrder.status).sort()).toEqual(returned);
      expect(Object.keys(boardOrder.priority).sort()).toEqual(returned);
      expect(titles([...tasks].sort((a, b) => boardOrder.status[a.id] - boardOrder.status[b.id]))).toEqual(dragged);
      expect(tasks.every((task) => task.labels[0]?.id === labelId)).toBe(true);
    }
  });

  it("counts a Daily card's undated subtasks the view leaves out", async () => {
    const card = await add("dated card", 0, { dueDate: "2026-12-13" });
    const done = await add("undated done", 1000, { parentTaskId: card.id });
    await add("undated open", 2000, { parentTaskId: card.id });
    await pool.query(`UPDATE tasks SET is_completed = true WHERE id = $1`, [done.id]);

    const view = await getDailyView(userId, "2026-12-13", "2026-12-13", NOW, { columns: { groupBy: "day", limits: {} } });

    expect(view.days[0].tasks.map((task) => [task.title, task.progress])).toEqual([["dated card", { done: 1, total: 2 }]]);
  });
});

describe("parseColumnRequest", () => {
  const parse = (query: Record<string, unknown>) => parseColumnRequest(query, ["status", "section"]);

  it("reads the grouping and per-column limits", () => {
    expect(parse({ columns: "section", limits: "section:none=20,section:abc-1=30" })).toEqual({
      groupBy: "section",
      limits: { "section:none": 20, "section:abc-1": 30 },
    });
    expect(parse({ columns: "status" })).toEqual({ groupBy: "status", limits: {} });
    expect(parse({})).toBeUndefined();
  });

  it.each([
    { columns: "day" },
    { columns: ["status", "section"] },
    { limits: "status:a=1" },
    { columns: "status", limits: "status:a=-1" },
    { columns: "status", limits: "bogus=1" },
    { columns: "status", limits: ["status:a=1", "status:b=1"] },
  ])("rejects %j with a 400", (query) => {
    expect(() => parse(query)).toThrow(expect.objectContaining({ statusCode: 400 }));
  });
});
