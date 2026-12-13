import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { getImportJob, startImportJob } from "../import/importJobs.js";
import type { ImportJobItem } from "../../types/import.js";

const item = (run: ImportJobItem["run"]): ImportJobItem => ({ sourcePath: "a", run, expected: () => false });

describe("import jobs (real Redis)", () => {
  beforeAll(connectRedis);
  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  it("refuses a second job while one runs, and allows the next once it ends", async () => {
    const userId = randomUUID();
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const id = await startImportJob(userId, [item(async () => { await held; return { outcome: "created", rootTaskIds: [] }; })]);

    await expect(startImportJob(userId, [])).rejects.toMatchObject({ code: "IMPORT_JOB_RUNNING" });
    release();
    await expect.poll(async () => (await getImportJob(userId, id)).status).toBe("finished");
    await expect.poll(async () => startImportJob(userId, []).then(() => "started", () => "busy")).toBe("started");
  });

  it("hides internal error text from the report", async () => {
    const userId = randomUUID();
    const id = await startImportJob(userId, [item(async () => { throw new Error("password=secret"); })]);
    await expect.poll(async () => (await getImportJob(userId, id)).status).toBe("finished");

    expect((await getImportJob(userId, id)).results).toEqual([{ sourcePath: "a", outcome: "failed", reason: "internal error" }]);
  });

  it("reports a running job that stopped reporting as interrupted", async () => {
    const [userId, id] = [randomUUID(), randomUUID()];
    const stale = { id, status: "running", total: 2, results: [], updatedAt: Date.now() - 10 * 60 * 1000 };
    await redisClient.set(`import-job:${userId}:${id}`, JSON.stringify(stale), { EX: 60 });

    expect((await getImportJob(userId, id)).status).toBe("interrupted");
  });
});
