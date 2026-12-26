import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import { createLabel, deleteLabel, ensureSeedLabels, listLabels, updateLabel } from "../labelService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const add = (name: string, color = "#65788a") => createLabel(userId(), { name, color });
const names = async () => (await listLabels(userId())).map((label) => label.name);

describe("labelService", () => {
  it("seeds three defaults once, even when two requests race", async () => {
    const [first, second] = await Promise.all([ensureSeedLabels(userId()), ensureSeedLabels(userId())]);

    expect([...first, ...second].map((l) => l.name)).toEqual(["feature", "bug", "chore"]);
    expect(await names()).toEqual(["bug", "chore", "feature"]);
    for (const label of [...first, ...second]) {
      await vi.waitFor(() => expect(h.eventsFor(label.id)).not.toHaveLength(0));
    }
  });

  it("does not seed over existing labels", async () => {
    await add("mine");

    await expect(ensureSeedLabels(userId())).resolves.toEqual([]);
    expect(await names()).toEqual(["mine"]);
  });

  it("creates and renames, rejecting duplicates and invalid input", async () => {
    const beta = await add("beta", "#7dbfb2");
    await add("alpha");
    expect(beta).toMatchObject({ name: "beta", color: "#7dbfb2" });
    expect(await names()).toEqual(["alpha", "beta"]);

    const conflict = { code: "CONFLICT", statusCode: 409 };
    await expect(add("alpha")).rejects.toMatchObject(conflict);
    await expect(updateLabel(beta.id, userId(), { name: "alpha" })).rejects.toMatchObject(conflict);
    for (const [name, color] of [["", "#65788a"], ["a".repeat(61), "#65788a"], ["my-label!", "#65788a"], ["ok", "hotpink"]]) {
      await expect(add(name, color)).rejects.toMatchObject({ statusCode: 400 });
    }
    await expect(updateLabel(beta.id, userId(), { name: "gamma" })).resolves.toMatchObject({ name: "gamma" });
  });

  it("keeps one user's labels out of another's reach", async () => {
    const label = await add("private");
    const stranger = h.state.stranger.userId;
    const notFound = { code: "NOT_FOUND", statusCode: 404 };

    await expect(listLabels(stranger)).resolves.toEqual([]);
    await expect(updateLabel(label.id, stranger, { name: "taken" })).rejects.toMatchObject(notFound);
    await expect(deleteLabel(label.id, stranger)).rejects.toMatchObject(notFound);
    expect(await names()).toEqual(["private"]);
  });

  it("deletes a label that is attached to a task", async () => {
    const label = await add("used");
    const task = await h.addTask(userId(), h.state.owner.collectionId);
    await pool.query("INSERT INTO task_labels (task_id, label_id) VALUES ($1, $2)", [task.id, label.id]);

    await expect(deleteLabel(label.id, userId())).resolves.toEqual({ success: true });

    expect(await names()).toEqual([]);
    const { rows } = await pool.query("SELECT 1 FROM task_labels WHERE task_id = $1", [task.id]);
    expect(rows).toEqual([]);
  });
});
