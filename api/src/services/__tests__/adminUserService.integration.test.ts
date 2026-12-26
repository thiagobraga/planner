import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { disableUser, enableUser, listUsers, revokeSessions } from "../adminUserService.js";
import { createPersonalToken, validatePersonalToken } from "../apiTokenService.js";
import { createSession, validateSession } from "../sessionService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const admin = () => h.state.owner.userId;
const target = () => h.state.member.userId;
const unknown = "00000000-0000-4000-8000-000000000009";
const credentials = async () => ({
  session: await createSession(target()),
  token: (await createPersonalToken(target(), { name: "t", scopes: ["read"], expiresInDays: 90 })).rawToken,
});
const works = async ({ session, token }: { session: string; token: string }) =>
  [await validateSession(session), await validatePersonalToken(token)].map(Boolean);

describe("listUsers", () => {
  it("searches by email or name and pages with a cursor", async () => {
    const marker = `zz${admin().slice(0, 8)}`;
    await pool.query("UPDATE users SET display_name = $2 || ' One' WHERE id = $1", [admin(), marker]);
    await pool.query("UPDATE users SET email = $2 || '@example.com' WHERE id = $1", [target(), marker]);
    await createSession(target());

    const first = await listUsers({ search: `  ${marker}  `, limit: 1 });
    const second = await listUsers({ search: marker, limit: 1, cursor: first.nextCursor! });

    expect(second.nextCursor).toBeNull();
    expect([...first.users, ...second.users].map((u) => u.id).sort()).toEqual([admin(), target()].sort());
    expect([...first.users, ...second.users].find((u) => u.id === target())).toMatchObject({
      activeSessions: 1, disabledAt: null, lastSeenAt: expect.any(String),
    });
    await expect(listUsers({ cursor: "not-a-real-cursor" })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("caps the page size at 100", async () => {
    await expect(listUsers({ limit: 5000 }).then((r) => r.users.length)).resolves.toBeLessThanOrEqual(100);
  });
});

describe("account moderation", () => {
  it("disabling revokes every credential and is idempotent; enabling does not restore them", async () => {
    const held = await credentials();

    const disabled = await disableUser(admin(), target());
    expect(disabled.disabledAt).not.toBeNull();
    expect(await works(held)).toEqual([false, false]);
    await expect(disableUser(admin(), target())).resolves.toMatchObject({ disabledAt: disabled.disabledAt });

    await expect(enableUser(admin(), target())).resolves.toMatchObject({ disabledAt: null });
    expect(await works(held)).toEqual([false, false]);
  });

  it("revokes credentials without disabling", async () => {
    const held = await credentials();

    await expect(revokeSessions(admin(), target())).resolves.toMatchObject({ disabledAt: null, activeSessions: 0 });

    expect(await works(held)).toEqual([false, false]);
  });

  it("refuses self-disable and unknown users", async () => {
    await expect(disableUser(admin(), admin())).rejects.toMatchObject({ code: "CANNOT_DISABLE_SELF", statusCode: 400 });
    for (const action of [disableUser, enableUser, revokeSessions]) {
      await expect(action(admin(), unknown)).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    }
  });
});
