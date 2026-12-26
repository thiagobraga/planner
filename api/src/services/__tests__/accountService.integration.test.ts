import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { deleteUserAccount, exportUserData } from "../accountService.js";
import { createPersonalToken, validatePersonalToken } from "../apiTokenService.js";
import { createComment } from "../commentService.js";
import { createFilter } from "../filterService.js";
import { createHabit, toggleCompletion } from "../habitService.js";
import { createLabel } from "../labelService.js";
import { createReminder } from "../reminderService.js";
import { createSection } from "../sectionService.js";
import { createSession, validateSession } from "../sessionService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;

describe("exportUserData", () => {
  it("returns every data category of that user only, without credentials", async () => {
    const task = await h.addTask(userId(), h.state.owner.collectionId, "Mine");
    await h.addTask(h.state.stranger.userId, h.state.stranger.collectionId, "Theirs");
    await createSection(h.state.owner.collectionId, userId(), { name: "Section" });
    await createLabel(userId(), { name: "legal", color: "#c9483b" });
    const habit = await createHabit(userId(), { name: "Water" });
    await toggleCompletion(userId(), habit.id, "2026-08-07", true);
    await createFilter(userId(), { name: "Urgent", query: "p1" });
    await createComment(task.id, userId(), "Looks good");
    await createReminder(task.id, userId(), new Date(Date.now() + 3_600_000).toISOString());

    const exported = await exportUserData(userId());

    expect(Object.keys(exported.user).sort()).toEqual(["createdAt", "displayName", "email"]);
    expect(JSON.stringify(exported)).not.toContain("test-only");
    expect(exported.tasks.map((t) => t.title)).toEqual(["Mine"]);
    expect(exported.collections).toHaveLength(1);
    for (const category of ["sections", "labels", "habits", "habitCompletions", "filters", "comments", "reminders"] as const) {
      expect(exported[category], category).toHaveLength(1);
    }
  });

  it("404s for an unknown user", async () => {
    await expect(exportUserData("00000000-0000-4000-8000-000000000009"))
      .rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
  });
});

describe("deleteUserAccount", () => {
  it("removes the user and their data and stops their credentials working", async () => {
    const session = await createSession(userId());
    const { rawToken } = await createPersonalToken(userId(), { name: "t", scopes: ["read"], expiresInDays: 90 });
    const task = await h.addTask(userId(), h.state.owner.collectionId);

    await deleteUserAccount(userId());

    await expect(validateSession(session)).resolves.toBeNull();
    await expect(validatePersonalToken(rawToken)).resolves.toBeNull();
    const { rows } = await pool.query(
      "SELECT 1 FROM users WHERE id = $1 UNION ALL SELECT 1 FROM tasks WHERE id = $2",
      [userId(), task.id],
    );
    expect(rows).toEqual([]);
    await expect(deleteUserAccount(userId())).rejects.toMatchObject({ statusCode: 404 });
  });
});
