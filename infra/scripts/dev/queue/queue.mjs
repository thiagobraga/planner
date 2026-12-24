// BullMQ side of `planner queue`. Called by infra/scripts/dev/planner-queue.sh, which starts Redis first.
//   add PRIORITY COMMAND...   list   wait ID   pending   work
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, rmSync } from 'node:fs';
import path from 'node:path';

import { Queue, QueueEvents, Worker } from 'bullmq';

const NAME = 'commands';
const KEEP_FINISHED = 50; // of each kind, completed and failed
const IDLE_CHECK_MS = 1000;
const STATES = ['active', 'prioritized', 'completed', 'failed'];

const stateDir = process.env.QUEUE_STATE_DIR;
const connection = { path: path.join(stateDir, 'redis.sock') };
const logFile = (id) => path.join(stateDir, 'logs', `${id}.log`);
const [action, ...args] = process.argv.slice(2);

async function withQueue(use) {
  const queue = new Queue(NAME, { connection });
  try {
    return await use(queue);
  } finally {
    await queue.close();
  }
}

const countPending = (queue) => queue.getJobCountByTypes('active', 'prioritized');

async function add(queue, [priority, ...command]) {
  const job = await queue.add(
    'command',
    { command, cwd: process.cwd() },
    {
      priority: Number(priority),
      removeOnComplete: { count: KEEP_FINISHED },
      removeOnFail: { count: KEEP_FINISHED },
    },
  );
  console.log(job.id);
}

async function list(queue) {
  for (const state of STATES) {
    for (const job of await queue.getJobs(state)) {
      const { command, cwd } = job.data;
      const shown = state === 'prioritized' ? 'waiting' : state;
      const result = state === 'failed' ? `  (${job.failedReason})` : '';
      console.log(
        `${job.id.padEnd(5)} ${shown.padEnd(10)} p${String(job.priority).padEnd(3)} ${path.basename(cwd)}: ${command.join(' ')}${result}`,
      );
    }
  }
}

async function wait(queue, [id]) {
  const job = await queue.getJob(id);
  if (!job) {
    console.error(`No job ${id}`);
    return 1;
  }
  const events = new QueueEvents(NAME, { connection });
  try {
    await job.waitUntilFinished(events);
    return 0;
  } catch (error) {
    console.error(`Job ${id} failed: ${error.message}`);
    return Number(/^exit (\d+)$/.exec(error.message)?.[1] ?? 1);
  } finally {
    await events.close();
  }
}

// The command goes through lock.sh, so queued and direct runs never overlap.
function runCommand({ id, data }) {
  rmSync(logFile(Number(id) - 4 * KEEP_FINISHED), { force: true });
  const log = openSync(logFile(id), 'w', 0o600);
  return new Promise((resolve, reject) => {
    const child = spawn('bash', [path.join(import.meta.dirname, 'lock.sh'), ...data.command], {
      cwd: data.cwd,
      stdio: ['ignore', log, log],
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(signal ? `killed by ${signal}` : `exit ${code}`));
    });
  }).finally(() => closeSync(log));
}

async function work(queue) {
  mkdirSync(path.join(stateDir, 'logs'), { recursive: true, mode: 0o700 });
  // A job whose worker died is failed, not repeated: its command may not be safe to run twice.
  const worker = new Worker(NAME, runCommand, { connection, maxStalledCount: 0 });
  worker.on('error', (error) => console.error(error.message));
  while ((await countPending(queue)) > 0) {
    await new Promise((resolve) => setTimeout(resolve, IDLE_CHECK_MS));
  }
  await worker.close();
}

const actions = {
  add,
  list,
  wait,
  work,
  pending: async (queue) => console.log(await countPending(queue)),
};
process.exitCode = (await withQueue((queue) => actions[action](queue, args))) ?? 0;
