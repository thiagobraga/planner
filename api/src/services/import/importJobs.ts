import { randomUUID } from "node:crypto";
import { redisClient } from "../../db/redis.js";
import { AppError } from "../../utils/AppError.js";
import type { ImportJob, ImportJobItem } from "../../types/import.js";

const KEEP_SECONDS = 24 * 60 * 60;
/** A job that has not reported for this long lost its process (restart or deploy). */
const STALE_MS = 2 * 60 * 1000;

const jobKey = (userId: string, id: string) => `import-job:${userId}:${id}`;
const activeKey = (userId: string) => `import-job-active:${userId}`;

async function save(userId: string, job: ImportJob): Promise<void> {
  job.updatedAt = Date.now();
  await redisClient.set(jobKey(userId, job.id), JSON.stringify(job), { EX: KEEP_SECONDS });
}

async function run(userId: string, job: ImportJob, items: ImportJobItem[]): Promise<void> {
  for (const item of items) {
    try {
      job.results.push({ sourcePath: item.sourcePath, ...(await item.run()) });
    } catch (err) {
      if (!(err instanceof AppError) && !item.expected(err)) console.error("[import-job] item failed:", err);
      const reason = err instanceof AppError || item.expected(err) ? (err as Error).message : "internal error";
      job.results.push({ sourcePath: item.sourcePath, outcome: "failed", reason });
    }
    await redisClient.expire(activeKey(userId), STALE_MS / 1000);
    await save(userId, job);
  }
  job.status = "finished";
  await save(userId, job);
}

/**
 * Import items one after another without holding the request open. Each item is
 * idempotent by its source, so a job cut short is finished by sending it again.
 */
export async function startImportJob(userId: string, items: ImportJobItem[]): Promise<string> {
  const id = randomUUID();
  const claimed = await redisClient.set(activeKey(userId), id, { NX: true, EX: STALE_MS / 1000 });
  if (!claimed) {
    throw new AppError({ code: "IMPORT_JOB_RUNNING", message: "Another import job is still running; wait for it to finish", statusCode: 409 });
  }
  const job: ImportJob = { id, status: "running", total: items.length, results: [], updatedAt: Date.now() };
  await save(userId, job);
  void run(userId, job, items)
    .catch((err) => console.error("[import-job] stopped:", err))
    .finally(() => redisClient.del(activeKey(userId)).catch(() => {}));
  return id;
}

export async function getImportJob(userId: string, id: string): Promise<ImportJob> {
  const raw = await redisClient.get(jobKey(userId, id));
  if (!raw) throw new AppError({ code: "NOT_FOUND", message: "Import job not found", statusCode: 404 });
  const job = JSON.parse(raw) as ImportJob;
  if (job.status === "running" && Date.now() - job.updatedAt > STALE_MS) job.status = "interrupted";
  return job;
}
