#!/usr/bin/env node
// Import spec folders into Planner without their text passing through a model.
//
//   PLANNER_URL=https://planner.example PLANNER_API_TOKEN=plnr_... \
//     node planner-import.mjs --collection Work [--completed] .specs/<folder>...
//
// Each folder needs plan.md; task.md is optional. Reads nothing else, needs Node 20+.
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const USAGE = "Usage: planner-import.mjs --collection <name|id> [--completed] <spec folder>...";
// The server takes 2 MB and 100 items per request; stay under both.
const MAX_BATCH_BYTES = 1_500_000;
const MAX_BATCH_ITEMS = 100;
const POLL_MS = 500;

/** The file's text, or null when it is missing or not a regular file (links are not followed). */
async function readRegular(file) {
  // One handle for the check and the read, so the file cannot be swapped in between.
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(() => null);
  if (!handle) return null;
  try {
    return (await handle.stat()).isFile() ? await handle.readFile("utf8") : null;
  } finally {
    await handle.close();
  }
}

async function readFolder(folder, completed) {
  const plan = await readRegular(path.join(folder, "plan.md"));
  if (plan === null) throw new Error(`${folder} has no plan.md`);
  const task = await readRegular(path.join(folder, "task.md"));
  const source = path.relative(process.cwd(), path.resolve(folder)).split(path.sep).join("/");
  const title = /^#\s+(.+)$/m.exec(plan)?.[1]?.trim() ?? path.basename(path.resolve(folder));
  return { source_path: source, title, plan, ...(task === null ? {} : { task }), ...(completed ? { completed: true } : {}) };
}

function batches(items) {
  const out = [[]];
  let bytes = 0;
  for (const item of items) {
    const size = Buffer.byteLength(JSON.stringify(item));
    const current = out.at(-1);
    if (current.length && (current.length >= MAX_BATCH_ITEMS || bytes + size > MAX_BATCH_BYTES)) {
      out.push([]);
      bytes = 0;
    }
    out.at(-1).push(item);
    bytes += size;
  }
  return out;
}

function endpoint(base) {
  const url = new URL("/api/v1/mcp", base);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".local");
  if (url.protocol !== "https:" && !local) throw new Error("PLANNER_URL must use https so the token is not sent in clear text");
  return url;
}

async function callTool(url, token, name, args) {
  for (;;) {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * Number(response.headers.get("retry-after") ?? 1)));
      continue;
    }
    const body = await response.json().catch(() => null);
    const text = body?.result?.content?.map((part) => part.text).join("\n");
    if (!response.ok || !text || body.result.isError) {
      throw new Error(text ?? body?.error?.message ?? `Planner answered ${response.status}`);
    }
    return text;
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { collection: { type: "string" }, completed: { type: "boolean" } },
  });
  const { PLANNER_URL: base, PLANNER_API_TOKEN: token } = process.env;
  if (!values.collection || positionals.length === 0) throw new Error(USAGE);
  if (!base || !token) throw new Error("Set PLANNER_URL and PLANNER_API_TOKEN");
  const url = endpoint(base);

  // Read every folder first: a typo stops the run before anything is written.
  const items = [];
  for (const folder of positionals) items.push(await readFolder(folder, values.completed));

  const totals = { created: 0, deduplicated: 0, failed: 0 };
  for (const batch of batches(items)) {
    const started = await callTool(url, token, "start_import_job", { collection: values.collection, items: batch });
    const jobId = /job:([0-9a-f-]{36})/.exec(started)?.[1];
    if (!jobId) throw new Error(started);
    let report;
    do {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      report = await callTool(url, token, "get_import_job", { job_id: jobId });
    } while (report.startsWith("Job running"));
    if (!report.startsWith("Job finished")) throw new Error(report);
    const [summary, ...lines] = report.split("\n");
    console.log(lines.join("\n"));
    for (const outcome of Object.keys(totals)) totals[outcome] += Number(new RegExp(`(\\d+) ${outcome}`).exec(summary)?.[1] ?? 0);
  }
  console.log(`${totals.created} created, ${totals.deduplicated} deduplicated, ${totals.failed} failed.`);
  if (totals.failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
