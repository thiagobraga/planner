import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import {
  createFilter,
  deleteFilter,
  evaluateSavedFilter,
  listFilters,
  updateFilter,
} from "../filterService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const names = async () => (await listFilters(userId())).map((f) => f.name);

describe("filterService", () => {
  it("creates, lists by name, updates and deletes", async () => {
    const work = await createFilter(userId(), { name: "Work", query: "p1" });
    await createFilter(userId(), { name: "Alpha", query: "p2" });
    expect(await names()).toEqual(["Alpha", "Work"]);

    await expect(updateFilter(work.id, userId(), { query: "p3" })).resolves.toMatchObject({ name: "Work", query: "p3" });
    await expect(deleteFilter(work.id, userId())).resolves.toEqual({ success: true });
    expect(await names()).toEqual(["Alpha"]);
  });

  it.each([
    { name: "", query: "p1" },
    { name: "a".repeat(121), query: "p1" },
    { name: "Empty", query: "" },
    { name: "Broken", query: "((" },
  ])("rejects %o", async (input) => {
    await expect(createFilter(userId(), input)).rejects.toMatchObject({ statusCode: 400 });
    expect(await names()).toEqual([]);
  });

  it("returns only the matching tasks the owner can reach", async () => {
    const hit = await h.addTask(userId(), h.state.owner.collectionId, "urgent");
    await h.addTask(userId(), h.state.owner.collectionId, "later");
    const theirs = await h.addTask(h.state.stranger.userId, h.state.stranger.collectionId, "theirs");
    await pool.query("UPDATE tasks SET priority = 1 WHERE id = ANY($1::uuid[])", [[hit.id, theirs.id]]);
    const filter = await createFilter(userId(), { name: "P1", query: "p1" });

    const results = await evaluateSavedFilter(filter.id, userId(), "2026-06-15");

    expect(results.map((r) => r.id)).toEqual([hit.id]);
  });

  it("keeps one user's filters out of another's reach", async () => {
    const filter = await createFilter(userId(), { name: "Mine", query: "p1" });
    const stranger = h.state.stranger.userId;
    const notFound = { code: "NOT_FOUND" };

    await expect(listFilters(stranger)).resolves.toEqual([]);
    await expect(updateFilter(filter.id, stranger, { name: "No" })).rejects.toMatchObject(notFound);
    await expect(deleteFilter(filter.id, stranger)).rejects.toMatchObject(notFound);
    await expect(evaluateSavedFilter(filter.id, stranger, "2026-06-15")).rejects.toMatchObject(notFound);
  });
});
