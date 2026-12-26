import { parseArgs } from "node:util";
import pool from "./pool.js";
import { fillStatuses } from "../services/status/fill.js";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { apply: { type: "boolean", default: false }, collection: { type: "string" } } });
  const run = (apply: boolean) => fillStatuses({ apply, collectionId: values.collection });

  const missing = await run(false);
  console.log(`Without statuses: ${missing.collections} collections. Without a status: ${missing.tasks} tasks.`);
  if (!values.apply) {
    console.log("Nothing was changed. Pass --apply to fill them.");
    return;
  }
  const left = await run(true);
  console.log(`Left after the run: ${left.collections} collections, ${left.tasks} tasks.`);
  if (left.collections + left.tasks > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error("Filling statuses failed:", error);
    process.exitCode = 1;
  })
  .finally(() => void pool.end());
