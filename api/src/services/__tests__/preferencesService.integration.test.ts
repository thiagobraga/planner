import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import { getPreferences, updatePreferences } from "../preferencesService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const create = () => pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId()]);
const events = () => h.eventsFor(userId()).filter((e) => e.entityType === "preferences");
const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";

describe("preferencesService", () => {
  it("404s when there are none", async () => {
    await expect(getPreferences(userId())).rejects.toMatchObject({ statusCode: 404 });
  });

  it("changes only the given fields and announces the saved result", async () => {
    await create();
    const before = await getPreferences(userId());

    const saved = await updatePreferences(userId(), {
      background: "nord-dark", locale: "pt-BR", hideCompletedTasks: true, showNotes: false,
      agentChangeNotices: false, collapsedCollectionIds: [FIRST, FIRST],
    });

    expect(saved).toEqual({
      ...before, background: "nord-dark", locale: "pt-BR", hideCompletedTasks: true, showNotes: false,
      agentChangeNotices: false, collapsedCollectionIds: [FIRST],
    });
    await expect(getPreferences(userId())).resolves.toEqual(saved);
    await vi.waitFor(() => expect(events()).toEqual([
      expect.objectContaining({ eventType: "updated", payload: saved }),
    ]));
  });

  it("merges board view modes per collection", async () => {
    await create();
    await updatePreferences(userId(), { boardViewModes: { [FIRST]: { layout: "columns" } } });

    const saved = await updatePreferences(userId(), { boardViewModes: { [SECOND]: { groupBy: "priority" } } });

    expect(saved.boardViewModes).toEqual({ [FIRST]: { layout: "columns" }, [SECOND]: { groupBy: "priority" } });
  });

  it("writes and announces nothing for empty or invalid input", async () => {
    await create();
    const before = await getPreferences(userId());

    await expect(updatePreferences(userId(), {})).resolves.toEqual(before);
    for (const input of [{ theme: "neon" }, { background: "purple" }, { collapsedCollectionIds: ["no"] }]) {
      await expect(updatePreferences(userId(), input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }

    await expect(getPreferences(userId())).resolves.toEqual(before);
    expect(events()).toEqual([]);
  });
});
