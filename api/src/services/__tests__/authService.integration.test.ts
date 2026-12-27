import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import { redisClient } from "../../db/redis.js";

// Mocked at the mail provider, so the real email is built and the token is read from what would be sent.
const send = vi.hoisted(() => {
  process.env.RESEND_API_KEY = "test";
  return vi.fn<(message: { to: string; html: string }) => Promise<{ error: null }>>();
});
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

import { createPersonalToken } from "../apiTokenService.js";
import { confirmPasswordReset, login, register, requestPasswordReset } from "../authService.js";
import { clearLoginRate } from "../rateLimitService.js";
import { validateSession } from "../sessionService.js";
import { failNextTransactionOn } from "./failQuery.js";

const PASSWORD = "Correct-horse-battery-staple-2";
const NEW_PASSWORD = "Another-long-passphrase-77";
let email: string;
let ip: string;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});
afterAll(async () => {
  await redisClient.quit();
});
beforeEach(() => {
  email = `auth-${crypto.randomUUID()}@example.com`;
  ip = crypto.randomUUID();
  send.mockReset().mockResolvedValue({ error: null });
});
afterEach(async () => {
  await clearLoginRate(email, ip);
  await redisClient.del(`rl:login:ip:${ip}`);
  await pool.query("DELETE FROM users WHERE LOWER(email) = LOWER($1)", [email]);
});

const signUp = (extra: { displayName?: string; timeZone?: string; locale?: string } = {}) =>
  register({ email, password: PASSWORD, ...extra });
const signIn = (password = PASSWORD) => login(email, password, ip);
const resetToken = async () => {
  await requestPasswordReset(email);
  return /reset-password\?token=([a-f0-9]{64})/.exec(send.mock.lastCall![0].html)![1]!;
};
const badCredentials = { code: "INVALID_CREDENTIALS", statusCode: 401, message: "Invalid email or password." };

describe("register", () => {
  it.each([
    ["email", { email: "not-an-email" }],
    ["password", { password: "" }],
    ["password", { password: "short" }],
    ["password", { password: "password12345678" }],
    ["displayName", { displayName: "" }],
    ["displayName", { displayName: "a".repeat(51) }],
  ])("rejects a bad %s: %o", async (field, input) => {
    await expect(register({ email, password: PASSWORD, ...input })).rejects.toMatchObject({
      code: "VALIDATION_ERROR", details: [expect.objectContaining({ field })],
    });
  });

  it("reports every invalid field at once", async () => {
    const error = await register({ email: "bad", password: "sh", displayName: "" }).catch((e) => e);
    expect(error.details).toHaveLength(3);
  });

  it.each([
    ["pt-BR", "pt-BR", "A fazer"],
    ["xx", "en", "Todo"],
    [undefined, "en", "Todo"],
  ])("signs up with the language %s: saves %s and creates the Inbox statuses in it", async (locale, saved, second) => {
    const user = await signUp({ locale });
    const { rows } = await pool.query(
      `SELECT p.locale, s.name FROM collections c
       JOIN preferences p ON p.user_id = c.user_id
       JOIN task_statuses s ON s.collection_id = c.id
       WHERE c.user_id = $1 AND c.is_inbox ORDER BY s.order_value`,
      [user.id],
    );
    expect(rows).toHaveLength(4);
    expect(rows[1]).toEqual({ locale: saved, name: second });
  });

  it("gives a new account the labels feature, bug and chore", async () => {
    const user = await signUp();

    const { rows } = await pool.query("SELECT name FROM labels WHERE user_id = $1 ORDER BY name", [user.id]);
    expect(rows.map((row) => row.name)).toEqual(["bug", "chore", "feature"]);
  });

  it("creates the user with an Inbox and refuses the same email again", async () => {
    const user = await signUp();

    expect(user).toMatchObject({ displayName: null, role: "user" });
    const inbox = await pool.query("SELECT 1 FROM collections WHERE user_id = $1 AND is_inbox", [user.id]);
    expect(inbox.rowCount).toBe(1);
    await expect(register({ email: email.toUpperCase(), password: PASSWORD }))
      .rejects.toMatchObject({ code: "EMAIL_IN_USE", statusCode: 409 });
  });

  it.each([
    ["America/Sao_Paulo", "America/Sao_Paulo"],
    [undefined, "UTC"],
    ["Not/AZone", "UTC"],
  ])("stores time zone %s as %s", async (timeZone, stored) => {
    const user = await signUp({ timeZone });

    const { rows } = await pool.query("SELECT time_zone FROM preferences WHERE user_id = $1", [user.id]);
    expect(rows).toEqual([{ time_zone: stored }]);
  });

  it("leaves no half-made account when a write fails", async () => {
    await failNextTransactionOn(/INSERT INTO preferences/);

    await expect(signUp()).rejects.toThrow("injected failure");

    const { rows } = await pool.query("SELECT 1 FROM users WHERE email = $1", [email]);
    expect(rows).toEqual([]);
  });
});

describe("login", () => {
  it("returns the user with their role and a working session", async () => {
    const created = await signUp({ displayName: "User" });
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [created.id]);

    const { user, rawToken } = await signIn();

    expect(user).toEqual({ id: created.id, email, displayName: "User", role: "admin" });
    await expect(validateSession(rawToken)).resolves.toMatchObject({ userId: created.id });
  });

  it("gives a disabled account no session and the wrong-password message", async () => {
    const user = await signUp();
    await pool.query("UPDATE users SET disabled_at = NOW() WHERE id = $1", [user.id]);

    await expect(signIn()).rejects.toMatchObject({ ...badCredentials, code: "ACCOUNT_DISABLED" });
    const sessions = await pool.query("SELECT 1 FROM sessions WHERE user_id = $1", [user.id]);
    expect(sessions.rows).toEqual([]);
  });

  it("locks after repeated failures, and a success resets the count", async () => {
    await signUp();
    const failTimes = async (times: number) => {
      for (let i = 0; i < times; i++) await expect(signIn("wrong")).rejects.toMatchObject(badCredentials);
    };

    await failTimes(9);
    await signIn();
    await failTimes(10);

    await expect(signIn()).rejects.toMatchObject({ code: "RATE_LIMITED", statusCode: 429 });
  }, 30_000);

  it("counts attempts against an unknown email too", async () => {
    for (let i = 0; i < 10; i++) await expect(signIn()).rejects.toMatchObject(badCredentials);

    await expect(signIn()).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("password reset", () => {
  it("answers the same for an unknown email and sends nothing", async () => {
    const unknown = await requestPasswordReset(email);
    expect(send).not.toHaveBeenCalled();
    await signUp();

    await expect(requestPasswordReset(email)).resolves.toEqual(unknown);
  });

  it("emails a link whose token is stored only as a hash", async () => {
    const user = await signUp();

    const token = await resetToken();

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: email }));
    const { rows } = await pool.query("SELECT token_hash FROM password_reset_tokens WHERE user_id = $1", [user.id]);
    expect(rows).toEqual([{ token_hash: crypto.createHash("sha256").update(token).digest("hex") }]);
  });

  it("changes the password once and revokes sessions, API tokens and connected apps", async () => {
    const user = await signUp();
    const { rawToken } = await signIn();
    await createPersonalToken(user.id, { name: "script", scopes: ["read"], expiresInDays: 90 });
    const clientId = `client-${crypto.randomUUID()}`;
    await pool.query("INSERT INTO oauth_clients (client_id, client_name, metadata) VALUES ($1, 'App', '{}')", [clientId]);
    await pool.query(
      "INSERT INTO oauth_grants (user_id, client_id, scopes, resource) VALUES ($1, $2, ARRAY['read'], 'r')",
      [user.id, clientId],
    );
    const token = await resetToken();

    await expect(confirmPasswordReset(token, NEW_PASSWORD)).resolves.toEqual({ success: true });

    await expect(validateSession(rawToken)).resolves.toBeNull();
    for (const table of ["api_tokens", "oauth_grants"]) {
      const { rows } = await pool.query(`SELECT revoked_at FROM ${table} WHERE user_id = $1`, [user.id]);
      expect(rows).toEqual([{ revoked_at: expect.any(Date) }]);
    }
    await expect(signIn()).rejects.toMatchObject(badCredentials);
    await expect(signIn(NEW_PASSWORD)).resolves.toBeDefined();
    await expect(confirmPasswordReset(token, PASSWORD)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await pool.query("DELETE FROM oauth_clients WHERE client_id = $1", [clientId]);
  });

  it("rejects an expired or unknown token and a missing password", async () => {
    const user = await signUp();
    const token = await resetToken();
    await expect(confirmPasswordReset(token, "")).rejects.toMatchObject({
      code: "VALIDATION_ERROR", details: [expect.objectContaining({ field: "newPassword" })],
    });
    await pool.query("UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL '1 second' WHERE user_id = $1", [user.id]);

    for (const bad of [token, "unknown"]) {
      await expect(confirmPasswordReset(bad, NEW_PASSWORD))
        .rejects.toMatchObject({ code: "TOKEN_INVALID", statusCode: 400 });
    }
  });

  it("keeps the old password and the token when the reset fails partway", async () => {
    await signUp();
    const token = await resetToken();
    await failNextTransactionOn(/UPDATE api_tokens/);

    await expect(confirmPasswordReset(token, NEW_PASSWORD)).rejects.toThrow("injected failure");

    await expect(signIn()).resolves.toBeDefined();
    await expect(confirmPasswordReset(token, NEW_PASSWORD)).resolves.toEqual({ success: true });
  });
});
