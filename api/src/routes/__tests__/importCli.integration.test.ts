import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from "vitest";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createPersonalToken } from "../../services/apiTokenService.js";
import { httpServer } from "../../index.js";

const CLI = fileURLToPath(new URL("../../../scripts/planner-import.mjs", import.meta.url));
let userId: string;
let url: string;
let root: string;

function run(args: string[], env: Record<string, string>): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd: root, env: { PATH: process.env.PATH, ...env } }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code) : 0, out: stdout + stderr });
    });
  });
}

async function folder(name: string, files: Record<string, string>) {
  await mkdir(path.join(root, ".specs", name), { recursive: true });
  for (const [file, text] of Object.entries(files)) await writeFile(path.join(root, ".specs", name, file), text);
}

describe("planner-import CLI (real server)", () => {
  let token: string;
  beforeAll(async () => {
    await connectRedis();
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    httpServer.close();
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });
  beforeEach(async () => {
    userId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `cli-${userId}@example.com`]);
    await pool.query("INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true)", [userId]);
    token = (await createPersonalToken(userId, { name: "cli", scopes: ["read", "write"], expiresInDays: 30 })).rawToken;
    root = await mkdtemp(path.join(tmpdir(), "planner-import-"));
  });
  afterEach(async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await rm(root, { recursive: true, force: true });
  });

  const env = () => ({ PLANNER_URL: url, PLANNER_API_TOKEN: token });
  const titles = async () =>
    (await pool.query("SELECT title FROM tasks WHERE user_id = $1 AND parent_task_id IS NULL ORDER BY title", [userId])).rows.map((r) => r.title);

  it("imports spec folders by path, attributed to the token, and is safe to rerun", async () => {
    await folder("guest", { "plan.md": "# Guest mode\n\nIntro\n", "task.md": "- [ ] build\n" });
    await folder("untitled", { "plan.md": "Just prose\n" });

    const first = await run(["--collection", "Inbox", ".specs/guest", ".specs/untitled"], env());
    const second = await run(["--collection", "Inbox", ".specs/guest", ".specs/untitled"], env());

    expect(first.out).toContain("2 created, 0 deduplicated, 0 failed");
    expect(second.out).toContain("0 created, 2 deduplicated, 0 failed");
    expect(first.code).toBe(0);
    expect(await titles()).toEqual(["Guest mode", "untitled"]);
    const actors = await pool.query("SELECT DISTINCT actor_type, actor_label FROM activity_events WHERE user_id = $1", [userId]);
    expect(actors.rows).toEqual([{ actor_type: "token", actor_label: "cli" }]);
  });

  it("exits non-zero and names the failures", async () => {
    await folder("ok", { "plan.md": "# Ok\n" });
    await folder("empty", {});

    const res = await run(["--collection", "Nope", ".specs/ok"], env());
    const missing = await run(["--collection", "Inbox", ".specs/ok", ".specs/empty"], env());

    expect(res.code).toBe(1);
    expect(res.out).toMatch(/failed \.specs\/ok · .*Nope/);
    expect(missing.code).toBe(1);
    expect(missing.out).toContain(".specs/empty has no plan.md");
    expect(await titles()).toEqual([]);
  });

  it("does not follow symlinks or send the token over plain http to another host", async () => {
    await writeFile(path.join(root, "secret"), "keep me local");
    await folder("linked", {});
    await symlink(path.join(root, "secret"), path.join(root, ".specs/linked/plan.md"));

    const linked = await run(["--collection", "Inbox", ".specs/linked"], env());
    const remote = await run(["--collection", "Inbox", ".specs/linked"], { ...env(), PLANNER_URL: "http://planner.example.com" });

    expect(linked.code).toBe(1);
    expect(linked.out).toContain("has no plan.md");
    expect(remote.code).toBe(1);
    expect(remote.out).toContain("https");
    expect(remote.out).not.toContain(token);
  });
});
