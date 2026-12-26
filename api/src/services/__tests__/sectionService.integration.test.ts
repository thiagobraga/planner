import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { createSection, deleteSection, listSections, updateSection } from "../sectionService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const owner = () => h.state.owner;
const add = (name: string) => createSection(owner().collectionId, owner().userId, { name });
const names = async () => (await listSections(owner().collectionId, owner().userId)).map((s) => s.name);

describe("sectionService", () => {
  it("creates in order, renames and reorders", async () => {
    await add("First");
    const second = await add("Second");
    expect(await names()).toEqual(["First", "Second"]);

    await updateSection(second.id, owner().userId, { name: "Renamed", position: 0 });

    expect(await names()).toEqual(["Renamed", "First"]);
  });

  it("rejects invalid names and positions", async () => {
    const section = await add("Valid");
    const invalid = { code: "VALIDATION_ERROR" };

    await expect(add("")).rejects.toMatchObject(invalid);
    await expect(add("a".repeat(121))).rejects.toMatchObject(invalid);
    await expect(updateSection(section.id, owner().userId, { name: "" })).rejects.toMatchObject(invalid);
    await expect(updateSection(section.id, owner().userId, { position: -1 })).rejects.toMatchObject(invalid);
  });

  it("hides sections from a stranger", async () => {
    const section = await add("Private");
    const { userId } = h.state.stranger;
    const notFound = { code: "NOT_FOUND", statusCode: 404 };

    await expect(listSections(owner().collectionId, userId)).rejects.toMatchObject(notFound);
    await expect(createSection(owner().collectionId, userId, { name: "No" })).rejects.toMatchObject(notFound);
    await expect(updateSection(section.id, userId, { name: "No" })).rejects.toMatchObject(notFound);
    await expect(deleteSection(section.id, userId)).rejects.toMatchObject(notFound);
  });

  it("lets only the owner delete, keeping the section's tasks", async () => {
    const section = await add("Doomed");
    const task = await h.addTask(owner().userId, owner().collectionId);
    await pool.query("UPDATE tasks SET section_id = $2 WHERE id = $1", [task.id, section.id]);

    await expect(deleteSection(section.id, h.state.member.userId))
      .rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    await expect(deleteSection(section.id, owner().userId)).resolves.toEqual({ success: true });

    expect(await names()).toEqual([]);
    const { rows } = await pool.query("SELECT section_id FROM tasks WHERE id = $1", [task.id]);
    expect(rows).toEqual([{ section_id: null }]);
  });
});
