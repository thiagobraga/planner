import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from "../customFieldService.js";
import { validateFieldValue } from "../customField/validate.js";
import { setTaskFields } from "../customField/values.js";
import { updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const { state } = h;
const NOT_FOUND = { code: "NOT_FOUND", statusCode: 404 };
const CONFLICT = { code: "CONFLICT", statusCode: 409 };
const INVALID = { code: "VALIDATION_ERROR", statusCode: 400 };
const names = (fields: { name: string }[]) => fields.map((field) => field.name);

describe("custom field scopes", () => {
  it("creates a personal field that nobody else can see or change", async () => {
    const { owner, member } = state;
    const field = await createCustomField(owner.userId, { name: "  Estimate " });

    expect(field).toMatchObject({ userId: owner.userId, collectionId: null, name: "Estimate", icon: "link", color: null, linkTemplate: null });
    expect(names(await listCustomFields(owner.userId))).toEqual(["Estimate"]);
    expect(await listCustomFields(member.userId)).toEqual([]);
    expect(await listCustomFields(member.userId, owner.collectionId)).toEqual([]);
    await expect(updateCustomField(field.id, member.userId, { name: "Mine" })).rejects.toMatchObject(NOT_FOUND);
    await expect(deleteCustomField(field.id, member.userId)).rejects.toMatchObject(NOT_FOUND);
  });

  it("lets every member of a collection manage its fields, and no stranger", async () => {
    const { owner, member, stranger } = state;
    const input = { name: "PR", icon: "pull-request" as const, collectionId: owner.collectionId, linkTemplate: "https://github.com/a/b/pull/{value}" };
    const field = await createCustomField(member.userId, input);
    expect(field).toMatchObject({ ...input, userId: null });
    expect(names(await listCustomFields(owner.userId, owner.collectionId))).toEqual(["PR"]);

    await expect(createCustomField(stranger.userId, { ...input, name: "Other" })).rejects.toMatchObject(NOT_FOUND);
    await expect(listCustomFields(stranger.userId, owner.collectionId)).rejects.toMatchObject(NOT_FOUND);
    await expect(updateCustomField(field.id, stranger.userId, { name: "Other" })).rejects.toMatchObject(NOT_FOUND);
    await expect(deleteCustomField(field.id, stranger.userId)).rejects.toMatchObject(NOT_FOUND);

    expect(await updateCustomField(field.id, member.userId, { name: "Pull request", linkTemplate: null }))
      .toMatchObject({ id: field.id, name: "Pull request", icon: "pull-request", linkTemplate: null });
    expect(await deleteCustomField(field.id, member.userId)).toEqual({ success: true });
    expect(await listCustomFields(owner.userId)).toEqual([]);
  });

  it("allows a name once per scope whatever its case, and offers the collection's field over a personal namesake", async () => {
    const { owner, member } = state;
    const personal = await createCustomField(owner.userId, { name: "PR" });
    const shared = await createCustomField(owner.userId, { name: "pr", collectionId: owner.collectionId });
    const branch = await createCustomField(owner.userId, { name: "Branch", collectionId: owner.collectionId });
    await createCustomField(member.userId, { name: "PR" });

    await expect(createCustomField(owner.userId, { name: "Pr" })).rejects.toMatchObject(CONFLICT);
    await expect(createCustomField(member.userId, { name: "PR", collectionId: owner.collectionId })).rejects.toMatchObject(CONFLICT);
    await expect(updateCustomField(branch.id, owner.userId, { name: "PR" })).rejects.toMatchObject(CONFLICT);
    expect(await updateCustomField(shared.id, owner.userId, { name: "PR" })).toMatchObject({ name: "PR" });

    expect((await listCustomFields(owner.userId, owner.collectionId)).map((f) => f.id)).toEqual([branch.id, shared.id]);
    expect((await listCustomFields(owner.userId)).map((f) => f.id).sort()).toEqual([branch.id, shared.id, personal.id].sort());
  });

  it("keeps one field when two requests create the same name at once", async () => {
    const { owner } = state;
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => createCustomField(owner.userId, { name: "PR" })));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const result of results) if (result.status === "rejected") expect(result.reason).toMatchObject(CONFLICT);
  });
});

describe("custom field color", () => {
  it("is optional, follows an update and can be removed without touching the rest", async () => {
    const { owner } = state;
    const field = await createCustomField(owner.userId, { name: "PR", color: "#7dbfb2" });
    expect(field).toMatchObject({ name: "PR", color: "#7dbfb2" });

    expect(await updateCustomField(field.id, owner.userId, { name: "Pull request" })).toMatchObject({ color: "#7dbfb2" });
    expect(await updateCustomField(field.id, owner.userId, { color: "hsl(120, 50%, 50%)" })).toMatchObject({ name: "Pull request", color: "hsl(120, 50%, 50%)" });
    expect(await updateCustomField(field.id, owner.userId, { color: null })).toMatchObject({ name: "Pull request", color: null });
    expect(await listCustomFields(owner.userId)).toMatchObject([{ id: field.id, color: null }]);
  });
});

describe("custom field limits", () => {
  it.each([
    ["an empty name", { name: "   " }],
    ["a long name", { name: "x".repeat(61) }],
    ["a name with a line break", { name: "a\nb" }],
    ["an unknown icon", { name: "PR", icon: "rocket" }],
    ["a color that is not one", { name: "PR", color: "red; background: url(//x.example)" }],
    ["an empty color", { name: "PR", color: "" }],
    ["a template without {value}", { name: "PR", linkTemplate: "https://x.example/" }],
    ["a template that picks the host", { name: "PR", linkTemplate: "https://{value}.example/" }],
    ["a template with credentials", { name: "PR", linkTemplate: "https://me:pw@x.example/{value}" }],
    ["a script template", { name: "PR", linkTemplate: "javascript:alert({value})" }],
    ["a long template", { name: "PR", linkTemplate: `https://x.example/{value}${"a".repeat(2048)}` }],
    ["a name that is not text", { name: 7 }],
  ])("refuses %s", async (_what, input) => {
    await expect(createCustomField(state.owner.userId, input as never)).rejects.toMatchObject(INVALID);
    expect(await listCustomFields(state.owner.userId)).toEqual([]);
  });

  it("validates an update the same way and leaves the field alone when it is refused", async () => {
    const { owner } = state;
    const field = await createCustomField(owner.userId, { name: "x".repeat(60), linkTemplate: "https://x.example/{value}" });

    for (const input of [{ name: "" }, { icon: "rocket" }, { color: "reddish" }, { linkTemplate: "https://{value}/" }]) {
      await expect(updateCustomField(field.id, owner.userId, input as never)).rejects.toMatchObject(INVALID);
    }
    expect(await listCustomFields(owner.userId)).toEqual([field]);
    expect(await updateCustomField(field.id, owner.userId, {})).toEqual(field);
  });

  it("holds 50 fields per scope", async () => {
    const { owner } = state;
    await pool.query(
      `INSERT INTO custom_fields (id, collection_id, name, icon)
       SELECT uuid_generate_v4(), $1, 'Field ' || n, 'link' FROM generate_series(1, 50) n`,
      [owner.collectionId],
    );
    await expect(createCustomField(owner.userId, { name: "One more", collectionId: owner.collectionId })).rejects.toMatchObject(INVALID);
    expect(await createCustomField(owner.userId, { name: "One more" })).toMatchObject({ name: "One more" });
  });

  it.each(["not-a-uuid", "00000000-0000-4000-8000-000000000000"])("answers 404 for the id %s", async (id) => {
    const { userId } = state.owner;
    await expect(updateCustomField(id, userId, { name: "x" })).rejects.toMatchObject(NOT_FOUND);
    await expect(deleteCustomField(id, userId)).rejects.toMatchObject(NOT_FOUND);
    await expect(listCustomFields(userId, id)).rejects.toMatchObject(NOT_FOUND);
    await expect(createCustomField(userId, { name: "x", collectionId: id })).rejects.toMatchObject(NOT_FOUND);
  });
});

describe("custom field events and activity", () => {
  it("tells the collection's current members about its fields, and records each change", async () => {
    const { owner } = state;
    const field = await createCustomField(owner.userId, { name: "PR", collectionId: owner.collectionId });
    await updateCustomField(field.id, owner.userId, { name: "Pull request" });
    await deleteCustomField(field.id, owner.userId);

    await expect.poll(() => h.eventsFor(field.id).map((e) => e.eventType)).toEqual(["created", "updated", "deleted"]);
    for (const event of h.eventsFor(field.id)) {
      expect(event).toMatchObject({ entityType: "custom_field", userId: owner.userId, collectionId: owner.collectionId, audience: "current-collection-members" });
    }
    expect(h.eventsFor(field.id)[1].payload).toMatchObject({ id: field.id, name: "Pull request" });
    expect((await h.activityFor(field.id)).map((a) => [a.event_type, a.collection_id])).toEqual([
      ["custom_field_created", owner.collectionId],
      ["custom_field_updated", owner.collectionId],
      ["custom_field_deleted", owner.collectionId],
    ]);
  });

  it("tells only the user about a personal field", async () => {
    const { owner } = state;
    const field = await createCustomField(owner.userId, { name: "Estimate" });

    await expect.poll(() => h.eventsFor(field.id)).toHaveLength(1);
    expect(h.eventsFor(field.id)[0]).toMatchObject({ eventType: "created", userId: owner.userId, payload: { name: "Estimate" } });
    expect(h.eventsFor(field.id)[0].collectionId ?? null).toBeNull();
    expect(h.eventsFor(field.id)[0].audience).toBeUndefined();
  });

  it("tells everyone whose tasks show the field, without its settings", async () => {
    const { owner } = state;
    const personal = await createCustomField(owner.userId, { name: "Estimate" });
    const from = await h.addCollection(owner.userId, "Site");
    const moved = await createCustomField(owner.userId, { name: "PR", collectionId: from });
    const task = await h.addTask(owner.userId, from);
    await setTaskFields(task.id, owner.userId, [
      validateFieldValue(personal.id, { value: "3d" }),
      validateFieldValue(moved.id, { value: "649" }),
    ]);
    await updateTask(task.id, owner.userId, { collectionId: owner.collectionId });

    for (const field of [personal, moved]) {
      await updateCustomField(field.id, owner.userId, { name: `${field.name} new` });
      await deleteCustomField(field.id, owner.userId);
      const toViewers = () => h.eventsFor(field.id).filter((event) => event.collectionId === owner.collectionId);
      await expect.poll(() => toViewers().map((event) => event.eventType)).toEqual(["updated", "deleted"]);
      for (const event of toViewers()) {
        expect(event.audience).toBe("current-collection-members");
        expect(event.payload).toBeUndefined();
      }
    }
  });
});
