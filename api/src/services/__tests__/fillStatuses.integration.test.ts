import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { fillStatuses } from "../status/fill.js";
import { createStatus } from "../statusService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const collectionId = () => h.state.owner.collectionId;
const fill = (apply: boolean) => fillStatuses({ apply, collectionId: collectionId() });

async function addTask(isCompleted: boolean) {
  const { id } = await h.addTask(h.state.owner.userId, collectionId());
  await pool.query("UPDATE tasks SET status_id = NULL, is_completed = $2 WHERE id = $1", [id, isCompleted]);
  return id;
}

const statusNames = async () =>
  (await pool.query("SELECT name FROM task_statuses WHERE collection_id = $1 ORDER BY order_value", [collectionId()])).rows.map((r) => r.name);

const statusOf = async (taskId: string) =>
  (await pool.query("SELECT s.name FROM tasks t LEFT JOIN task_statuses s ON s.id = t.status_id WHERE t.id = $1", [taskId])).rows[0].name;

describe("fillStatuses", () => {
  let open: string;
  let done: string;
  beforeEach(async () => {
    await pool.query("INSERT INTO preferences (user_id, locale) VALUES ($1, 'pt-BR')", [h.state.owner.userId]);
    open = await addTask(false);
    done = await addTask(true);
  });

  it("only counts what is missing in a dry run", async () => {
    expect(await fill(false)).toEqual({ collections: 1, tasks: 2 });
    expect(await statusNames()).toEqual([]);
    expect(await statusOf(open)).toBeNull();
  });

  it("creates the statuses in the owner's language and files every task, and a second run finds nothing", async () => {
    expect(await fill(true)).toEqual({ collections: 0, tasks: 0 });
    expect(await statusNames()).toEqual(["Backlog", "A fazer", "Fazendo", "Concluído"]);
    expect(await statusOf(open)).toBe("Backlog");
    expect(await statusOf(done)).toBe("Concluído");

    await fill(true);
    expect(await statusNames()).toHaveLength(4);
  });

  it("keeps the statuses a collection already has and the tasks already in one", async () => {
    await createStatus(collectionId(), h.state.owner.userId, { name: "Shipped" });
    const next = await createStatus(collectionId(), h.state.owner.userId, { name: "Next" });
    const doing = await createStatus(collectionId(), h.state.owner.userId, { name: "Doing" });
    const filed = await addTask(false);
    await pool.query("UPDATE tasks SET status_id = $2 WHERE id = $1", [filed, doing.id]);
    expect(await fill(true)).toEqual({ collections: 0, tasks: 0 });
    expect(await statusNames()).toEqual(["Shipped", next.name, "Doing"]);
    expect(await statusOf(open)).toBe("Next");
    expect(await statusOf(done)).toBe("Shipped");
    expect(await statusOf(filed)).toBe("Doing");
  });
});
