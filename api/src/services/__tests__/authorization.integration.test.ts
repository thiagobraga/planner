import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { listActivity } from "../activityService.js";
import { assignTask, listCollaborators, removeCollaborator } from "../collaborationService.js";
import { createComment, deleteComment, listComments, updateComment } from "../commentService.js";
import { createFilter, evaluateSavedFilter } from "../filterService.js";
import { createReminder, listRemindersForTask } from "../reminderService.js";
import { completeTask, deleteTask, reopenTask, updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
let ids: { task: string; comment: string; filter: string };

beforeEach(async () => {
  const { userId, collectionId } = h.state.owner;
  const task = await h.addTask(userId, collectionId);
  ids = {
    task: task.id,
    comment: (await createComment(task.id, userId, "mine")).id,
    filter: (await createFilter(userId, { name: "Mine", query: "p1" })).id,
  };
});

const scenarios: [string, (intruder: string) => Promise<unknown>][] = [
  ["updateTask", (user) => updateTask(ids.task, user, { title: "x" })],
  ["completeTask", (user) => completeTask(ids.task, user)],
  ["reopenTask", (user) => reopenTask(ids.task, user)],
  ["deleteTask", (user) => deleteTask(ids.task, user)],
  ["listComments", (user) => listComments(ids.task, user)],
  ["createComment", (user) => createComment(ids.task, user, "hello")],
  ["updateComment", (user) => updateComment(ids.comment, user, "hello")],
  ["deleteComment", (user) => deleteComment(ids.comment, user)],
  ["listRemindersForTask", (user) => listRemindersForTask(ids.task, user)],
  ["createReminder", (user) => createReminder(ids.task, user, new Date(Date.now() + 3_600_000).toISOString())],
  ["listActivity", (user) => listActivity(user, { collectionId: h.state.owner.collectionId })],
  ["listCollaborators", (user) => listCollaborators(h.state.owner.collectionId, user)],
  ["removeCollaborator", (user) => removeCollaborator(h.state.owner.collectionId, h.state.member.userId, user)],
  ["assignTask", (user) => assignTask(ids.task, user, user)],
  ["evaluateSavedFilter", (user) => evaluateSavedFilter(ids.filter, user, "2026-06-15")],
];

describe("a stranger", () => {
  it.each(scenarios)("cannot %s", async (_name, run) => {
    const snapshot = async () =>
      (await pool.query(
        `SELECT t.title, t.is_completed, t.assignee_user_id, c.body,
                (SELECT count(*) FROM reminders r WHERE r.task_id = t.id) AS reminders,
                (SELECT count(*) FROM collaborators m WHERE m.collection_id = t.collection_id) AS members
         FROM tasks t LEFT JOIN comments c ON c.task_id = t.id WHERE t.id = $1`,
        [ids.task],
      )).rows;
    const before = await snapshot();

    const error = await run(h.state.stranger.userId).catch((e: { statusCode?: number }) => e);

    expect([403, 404]).toContain((error as { statusCode?: number }).statusCode);
    expect(await snapshot()).toEqual(before);
  });
});
