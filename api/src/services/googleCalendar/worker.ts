import { isDeepStrictEqual } from "node:util";
import { AppError } from "../../utils/AppError.js";
import { GoogleError, isGone, openCalendar, type OpenCalendar } from "./client.js";
import { getAccessToken, isAvailable, publishCalendarState } from "./connection.js";
import { toGoogleEvent, type GoogleEvent } from "./mapping.js";
import {
  deleteOrphans,
  dueConnections,
  finishItem,
  nextItem,
  postponeItem,
  releaseLease,
  renewLease,
  saveLink,
  takeLease,
  type Lease,
  type Link,
  type Outcome,
  type QueuedItem,
} from "./queue.js";

const RUN_INTERVAL_MS = 5_000;
const PUBLISH_INTERVAL_MS = 1_000;
/** How many event ids to try before the item counts as refused. */
const MAX_NEW_IDS = 3;

const isUpToDate = ({ link }: QueuedItem, event: GoogleEvent | null) =>
  event ? isDeepStrictEqual(link.base, event) : link.eventId === null;

/**
 * The link is saved before the event is created, so that after a crash it
 * still says which event Google may have.
 */
async function createEvent(calendar: OpenCalendar, item: QueuedItem, event: GoogleEvent): Promise<Link> {
  const first = item.link.base ? item.link.generation + 1 : item.link.generation;
  for (let generation = first; generation < first + MAX_NEW_IDS; generation++) {
    const eventId = `${item.taskId.replaceAll("-", "")}${generation}`;
    await saveLink(item, { eventId, generation, base: null });
    // A taken id is this item's own event, from an attempt that was cut short or from before it was deleted.
    if (await calendar.insert(eventId, event) || await calendar.patch(eventId, event)) {
      return { eventId, generation, base: event };
    }
  }
  throw new Error("Google accepts no event id for this item");
}

/** Makes Google match, and returns what it then has. */
async function send(calendar: OpenCalendar, item: QueuedItem, event: GoogleEvent | null): Promise<Link> {
  const { eventId, generation, base } = item.link;
  if (!event) {
    if (eventId) await calendar.remove(eventId);
    return { eventId: null, generation: generation + 1, base: null };
  }
  if (eventId && base && await calendar.patch(eventId, event)) return { eventId, generation, base: event };
  return createEvent(calendar, item, event);
}

/** Works through the queue of one connection. Throws when the connection, not one item, has a problem. */
async function sendQueue(lease: Lease, signal?: AbortSignal): Promise<Outcome> {
  let calendar: OpenCalendar | null = null;
  let publishedAt = Date.now();

  while (!signal?.aborted && await renewLease(lease)) {
    const item = await nextItem(lease.id);
    if (!item) return "synced";
    try {
      const event = item.wanted && toGoogleEvent(item.wanted, item.userTimeZone);
      if (isUpToDate(item, event)) {
        await finishItem(item, item.link);
      } else {
        calendar ??= openCalendar(await getAccessToken(lease), lease.calendar_id);
        await finishItem(item, await send(calendar, item, event));
      }
    } catch (err) {
      if (err instanceof GoogleError || err instanceof AppError) throw err;
      const { message } = err as Error;
      console.error(`[google-calendar] item ${item.taskId} was not sent: ${message}`);
      await postponeItem(item, message);
    }
    if (Date.now() - publishedAt >= PUBLISH_INTERVAL_MS) {
      publishedAt = Date.now();
      await publishCalendarState(lease.user_id);
    }
  }
  return "stopped";
}

async function syncConnection(connectionId: string, signal?: AbortSignal): Promise<void> {
  const lease = await takeLease(connectionId);
  if (!lease) return;
  let outcome: Outcome;
  try {
    outcome = await sendQueue(lease, signal);
  } catch (err) {
    console.error(`[google-calendar] connection ${connectionId} stopped: ${(err as Error).message}`);
    outcome = isGone(err) ? "calendar_missing" : "unavailable";
  }
  await releaseLease(lease, outcome);
  await publishCalendarState(lease.user_id);
}

export async function syncDue(signal?: AbortSignal): Promise<void> {
  await deleteOrphans();
  for (const connectionId of await dueConnections()) {
    if (signal?.aborted) return;
    await syncConnection(connectionId, signal);
  }
}

/** Returns a function that stops the worker once the item it is sending is done. */
export function startCalendarWorker(): () => Promise<void> {
  if (!isAvailable()) return () => Promise.resolve();
  const stopping = new AbortController();
  let running: Promise<void> | null = null;

  const timer = setInterval(() => {
    running ??= syncDue(stopping.signal)
      .catch((err: unknown) => console.error(`[google-calendar] sync failed: ${(err as Error).message}`))
      .finally(() => { running = null; });
  }, RUN_INTERVAL_MS);
  timer.unref();

  return async () => {
    clearInterval(timer);
    stopping.abort();
    await running;
  };
}
