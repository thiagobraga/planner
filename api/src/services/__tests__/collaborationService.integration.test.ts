import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import {
  acceptInvitation,
  assignTask,
  inviteToCollection,
  listCollaborators,
  removeCollaborator,
} from "../collaborationService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const owner = () => h.state.owner;
const emailOf = async (userId: string) =>
  (await pool.query<{ email: string }>("SELECT email FROM users WHERE id = $1", [userId])).rows[0].email;
const invite = async (userId: string) =>
  inviteToCollection(owner().collectionId, owner().userId, await emailOf(userId));
const members = async () =>
  (await pool.query("SELECT user_id FROM collaborators WHERE collection_id = $1", [owner().collectionId]))
    .rows.map((r) => r.user_id);
const assignee = async (taskId: string) =>
  (await pool.query("SELECT assignee_user_id FROM tasks WHERE id = $1", [taskId])).rows[0].assignee_user_id;

describe("inviteToCollection", () => {
  it("rejects invalid, oversized and ReDoS-shaped emails quickly", async () => {
    const started = performance.now();
    for (const email of ["not-an-email", `${"a".repeat(300)}@example.com`, `!@!.${"!.".repeat(20000)}`]) {
      await expect(inviteToCollection(owner().collectionId, owner().userId, email))
        .rejects.toMatchObject({ statusCode: 400 });
    }
    expect(performance.now() - started).toBeLessThan(100);
  });

  it("is owner only and never stores the token in plain text", async () => {
    for (const { userId } of [h.state.member, h.state.stranger]) {
      await expect(inviteToCollection(owner().collectionId, userId, "a@b.com"))
        .rejects.toMatchObject({ statusCode: 403 });
    }

    const { invitation, token } = await invite(h.state.stranger.userId);

    const { rows } = await pool.query("SELECT * FROM collection_invitations WHERE id = $1", [invitation.id]);
    expect(token).not.toBe("");
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});

describe("acceptInvitation", () => {
  it("adds the invited user once", async () => {
    const { stranger } = h.state;
    const { token } = await invite(stranger.userId);

    await expect(acceptInvitation(token, stranger.userId))
      .resolves.toEqual({ collectionId: owner().collectionId });

    expect(await members()).toContain(stranger.userId);
    await expect(acceptInvitation(token, stranger.userId)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects an unknown token and another account", async () => {
    const { token } = await invite(h.state.member.userId);

    await expect(acceptInvitation("unknown", h.state.stranger.userId)).rejects.toMatchObject({ statusCode: 404 });
    await expect(acceptInvitation(token, h.state.stranger.userId)).rejects.toMatchObject({ statusCode: 403 });
    expect(await members()).not.toContain(h.state.stranger.userId);
  });
});

describe("collaborator management", () => {
  it("hides the member list from a stranger", async () => {
    await expect(listCollaborators(owner().collectionId, h.state.stranger.userId))
      .rejects.toMatchObject({ statusCode: 404 });
  });

  it("lets only the owner remove a member, unassigning their tasks", async () => {
    const { member } = h.state;
    const task = await h.addTask(owner().userId, owner().collectionId);
    await assignTask(task.id, member.userId, owner().userId);
    expect(await assignee(task.id)).toBe(member.userId);

    await expect(removeCollaborator(owner().collectionId, member.userId, member.userId))
      .rejects.toMatchObject({ statusCode: 403 });
    await expect(removeCollaborator(owner().collectionId, member.userId, owner().userId))
      .resolves.toEqual({ success: true });

    expect(await members()).not.toContain(member.userId);
    expect(await assignee(task.id)).toBeNull();
  });

  it("assigns only within the collection and only for those with access", async () => {
    const { member, stranger } = h.state;
    const task = await h.addTask(owner().userId, owner().collectionId);

    await expect(assignTask(task.id, stranger.userId, stranger.userId)).rejects.toMatchObject({ statusCode: 404 });
    await expect(assignTask(task.id, stranger.userId, owner().userId)).rejects.toMatchObject({ statusCode: 400 });
    await assignTask(task.id, owner().userId, member.userId);
    expect(await assignee(task.id)).toBe(owner().userId);
    await assignTask(task.id, null, owner().userId);
    expect(await assignee(task.id)).toBeNull();
  });
});
