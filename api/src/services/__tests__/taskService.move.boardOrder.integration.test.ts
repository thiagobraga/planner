import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import pool from "../../db/pool.js";
import { createTask, moveTask } from "../taskService.js";

let userId: string;
let collectionId: string;

describe("priority column move order (real PostgreSQL)", () => {
  beforeEach(async () => {
    userId = crypto.randomUUID();
    collectionId = crypto.randomUUID();
    await pool.query(`INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')`, [
      userId,
      `board-order-${userId}@example.com`,
    ]);
    await pool.query(`INSERT INTO collections (id, user_id, name, color) VALUES ($1, $2, 'Work', '#c9483b')`, [
      collectionId,
      userId,
    ]);
  });

  afterEach(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
  });

  it("orders seeded and unseeded cards by position, else order_value, like the board", async () => {
    const task = (title: string, orderValue: number) =>
      createTask(userId, { title, collectionId, orderValue, priority: 2 });
    const a = await task("A", 0);
    const b = await task("B", 1000);
    const c = await task("C", 2000);
    const x = await task("X", 9000);
    await pool.query(
      `INSERT INTO task_order (user_id, task_id, scope_type, scope_id, position)
       VALUES ($1, $2, 'priority', '2', 500)`,
      [userId, c.id],
    );

    // Board shows A(0), C(500), B(1000). X is dropped right below A.
    await moveTask(x.id, userId, {
      parentTaskId: null,
      scope: { kind: "priority", collectionId, priority: 2 },
      position: 1,
      afterTaskId: a.id,
    });

    const result = await pool.query(
      `SELECT t.id FROM tasks t
       LEFT JOIN task_order o ON o.task_id = t.id AND o.scope_type = 'priority' AND o.scope_id = '2'
       WHERE t.user_id = $1
       ORDER BY COALESCE(o.position, t.order_value), t.created_at`,
      [userId],
    );
    expect(result.rows.map((row) => row.id)).toEqual([a.id, x.id, c.id, b.id]);
  });

  it("orders a day column the same way, and falls back to the index for an unknown card", async () => {
    const task = (title: string, orderValue: number) =>
      createTask(userId, { title, collectionId, orderValue, dueDate: "2026-12-13" });
    const a = await task("A", 0);
    const b = await task("B", 1000);
    const c = await task("C", 2000);
    const x = await task("X", 9000);
    await pool.query(`DELETE FROM task_order WHERE user_id = $1`, [userId]);
    await pool.query(
      `INSERT INTO task_order (user_id, task_id, scope_type, scope_id, position)
       VALUES ($1, $2, 'day', '2026-12-13', 500)`,
      [userId, c.id],
    );

    await moveTask(x.id, userId, {
      parentTaskId: null,
      dueDate: "2026-12-13",
      scope: { kind: "day", dueDate: "2026-12-13" },
      position: 1,
      afterTaskId: crypto.randomUUID(),
    });

    const result = await pool.query(
      `SELECT t.id FROM tasks t
       LEFT JOIN task_order o ON o.task_id = t.id AND o.scope_type = 'day' AND o.scope_id = '2026-12-13'
       WHERE t.user_id = $1
       ORDER BY COALESCE(o.position, t.order_value), t.created_at`,
      [userId],
    );
    expect(result.rows.map((row) => row.id)).toEqual([a.id, x.id, c.id, b.id]);
  });
});
