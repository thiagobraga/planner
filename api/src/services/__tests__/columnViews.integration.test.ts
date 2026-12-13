import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import pool from "../../db/pool.js";
import { createTask } from "../taskService.js";
import { getCollectionView } from "../viewService.js";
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
