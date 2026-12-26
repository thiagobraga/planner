import crypto from "node:crypto";
import express, { type Express } from "express";
import request from "supertest";
import pool from "../../db/pool.js";
import { errorHandler } from "../../middleware/errorHandler.js";
import mainRouter from "../index.js";

export async function createUser(prefix: string): Promise<{ id: string; email: string }> {
  const id = crypto.randomUUID();
  const email = `${prefix}-${id}@example.com`;
  await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [id, email]);
  await pool.query("INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true)", [id]);
  return { id, email };
}

export async function deleteUsers(...ids: string[]): Promise<void> {
  await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [ids]);
}

/** The cookies and header a browser would send with a write. */
export async function csrfHeaders(app: Express, sessionCookie: string) {
  const primer = await request(app).get("/api/v1/views/inbox").set("Cookie", sessionCookie);
  const csrf = (primer.headers["set-cookie"] as unknown as string[])
    .find((c) => c.startsWith("planner_csrf="))!
    .split(";")[0]!;
  return {
    Cookie: `${sessionCookie}; ${csrf}`,
    "X-XSRF-TOKEN": decodeURIComponent(csrf.split("=")[1]!).split(":")[0]!,
  };
}

/** The real /api/v1 router behind a session stand-in that trusts the X-User-Id header. */
export function apiApp(): Express {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.userId = req.get("X-User-Id");
    req.authMethod = "session";
    next();
  });
  app.use("/api/v1", mainRouter);
  app.use(errorHandler);
  return app;
}

export function client(app: Express, userId: string) {
  const call = (method: "get" | "post" | "patch" | "put" | "delete") => (path: string) =>
    request(app)[method](`/api/v1${path}`).set("X-User-Id", userId);
  return { get: call("get"), post: call("post"), patch: call("patch"), put: call("put"), delete: call("delete") };
}
