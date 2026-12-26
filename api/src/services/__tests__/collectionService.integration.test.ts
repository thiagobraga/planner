import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import { archiveCollection, deleteCollection, listCollections, updateCollection } from "../collectionService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const owner = () => h.state.owner;
const add = (name: string, parentId: string | null = null) => h.addCollection(owner().userId, name, parentId);
const update = (id: string, input: Parameters<typeof updateCollection>[2]) => updateCollection(id, owner().userId, input);
const ids = async (userId: string) => (await listCollections(userId)).map((c) => c.id);
const expectEvent = (id: string) => vi.waitFor(() => expect(h.eventsFor(id)).not.toHaveLength(0));

describe("collectionService", () => {
  it("lists owned and shared collections only", async () => {
    expect(await ids(h.state.member.userId)).toContain(owner().collectionId);
    expect(await ids(h.state.stranger.userId)).not.toContain(owner().collectionId);
  });

  it("refuses changes from anyone but the owner", async () => {
    for (const { userId } of [h.state.member, h.state.stranger]) {
      const id = owner().collectionId;
      await expect(updateCollection(id, userId, { name: "No" })).rejects.toMatchObject({ statusCode: 404 });
      await expect(archiveCollection(id, userId)).rejects.toMatchObject({ statusCode: 404 });
      await expect(deleteCollection(id, userId)).rejects.toMatchObject({ statusCode: 404 });
    }
    expect(await ids(owner().userId)).toContain(owner().collectionId);
  });

  it("renames, recolors and archives, announcing each change", async () => {
    const id = await add("Old");

    await expect(update(id, { name: "New", color: "#d56b64" })).resolves.toMatchObject({ name: "New", color: "#d56b64" });
    await expect(archiveCollection(id, owner().userId)).resolves.toMatchObject({ isArchived: true });

    await expectEvent(id);
    await expect(update(id, { color: "not-a-color" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("rejects a sibling's name but allows it under another parent", async () => {
    const parent = await add("Parent");
    await add("artwork");
    const nested = await add("Nested", parent);
    const root = await add("Root");

    await expect(update(root, { name: "artwork" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(update(nested, { name: "artwork" })).resolves.toMatchObject({ name: "artwork" });
  });

  it("rejects self-parenting, cycles and too-deep nesting", async () => {
    const root = await add("L1");
    const second = await add("L2", root);
    const third = await add("L3", second);
    const fourth = await add("L4", third);
    const loose = await add("Loose");
    const invalid = { code: "VALIDATION_ERROR", statusCode: 400 };

    await expect(update(root, { parentId: root })).rejects.toMatchObject(invalid);
    await expect(update(root, { parentId: third })).rejects.toMatchObject(invalid);
    await expect(update(loose, { parentId: fourth })).rejects.toMatchObject({ code: "MAX_DEPTH_EXCEEDED" });
  });

  it("protects the inbox", async () => {
    const id = owner().collectionId;
    await pool.query("UPDATE collections SET is_inbox = true WHERE id = $1", [id]);
    const protectedError = { code: "INBOX_PROTECTED" };

    await expect(update(id, { name: "Renamed" })).rejects.toMatchObject(protectedError);
    await expect(archiveCollection(id, owner().userId)).rejects.toMatchObject(protectedError);
    await expect(deleteCollection(id, owner().userId)).rejects.toMatchObject(protectedError);
  });

  it("deletes child collections and their tasks with the parent", async () => {
    const parent = await add("Parent");
    const child = await add("Child", parent);
    const task = await h.addTask(owner().userId, child);

    await expect(deleteCollection(parent, owner().userId)).resolves.toEqual({ success: true });

    const remaining = await ids(owner().userId);
    expect(remaining).not.toContain(parent);
    expect(remaining).not.toContain(child);
    const { rows } = await pool.query("SELECT 1 FROM tasks WHERE id = $1", [task.id]);
    expect(rows).toEqual([]);
    await expectEvent(parent);
  });
});
