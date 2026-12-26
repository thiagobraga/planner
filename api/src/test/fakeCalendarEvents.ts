export type FakeReply = [number, object | null];

interface FakeMoment {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface FakeEvent {
  id: string;
  status: "confirmed" | "cancelled";
  summary: string;
  start: FakeMoment;
  end: FakeMoment;
  recurrence?: string[];
}

export const fakeError = (code: number, reason: string): FakeReply =>
  [code, { error: { code, message: reason, errors: [{ domain: "global", reason }] } }];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Google's patch: null removes a field, objects merge, arrays are replaced. */
function merge(target: Record<string, unknown>, change: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...target };
  for (const [key, value] of Object.entries(change)) {
    if (value === null) delete merged[key];
    else merged[key] = isObject(value) ? merge(isObject(merged[key]) ? merged[key] : {}, value) : value;
  }
  return merged;
}

function isValid({ id, start, end, recurrence = [] }: FakeEvent): boolean {
  const isAllDay = start.date !== undefined;
  const moments = [start, end].map((moment) => {
    const known = isAllDay ? moment.date && !moment.dateTime : moment.dateTime && moment.timeZone && !moment.date;
    return known ? Date.parse(moment.date ?? `${moment.dateTime}Z`) : NaN;
  });
  const until = /UNTIL=([^;]+)/.exec(recurrence[0] ?? "")?.[1];
  return /^[a-v0-9]{5,1024}$/.test(id) && moments[0] < moments[1]
    && (until === undefined || (isAllDay ? /^\d{8}$/ : /^\d{8}T\d{6}Z$/).test(until));
}

/** The events of every calendar, with the rules Google applies to a write. */
export function createFakeEvents() {
  const stored = new Map<string, Map<string, FakeEvent>>();
  const refusedTitles = new Set<string>();
  const options = { canReviveDeleted: true };

  function eventsOf(calendarId: string): Map<string, FakeEvent> {
    const events = stored.get(calendarId) ?? new Map<string, FakeEvent>();
    stored.set(calendarId, events);
    return events;
  }

  function save(events: Map<string, FakeEvent>, event: FakeEvent): FakeReply {
    if (!isValid(event) || refusedTitles.has(event.summary)) return fakeError(400, "invalid");
    events.set(event.id, event);
    return [200, event];
  }

  return {
    refusedTitles,
    options,

    /** What the user sees in the calendar. */
    visible(calendarId: string): FakeEvent[] {
      return [...eventsOf(calendarId).values()].filter(({ status }) => status !== "cancelled");
    },

    /** The user deletes an event in Google Calendar. */
    remove(calendarId: string, eventId: string): void {
      const event = eventsOf(calendarId).get(eventId);
      if (event) event.status = "cancelled";
    },

    write(method: string, calendarId: string, eventId: string, body: string): FakeReply {
      const events = eventsOf(calendarId);
      const change = body ? JSON.parse(body) as FakeEvent : null;
      if (method === "POST" && change) {
        // Google never frees the id of a deleted event.
        return events.has(change.id) ? fakeError(409, "duplicate") : save(events, { ...change, status: "confirmed" });
      }
      const event = events.get(eventId);
      if (!event) return fakeError(404, "notFound");
      if (method === "PATCH" && change) {
        if (event.status === "cancelled" && !options.canReviveDeleted) return fakeError(410, "deleted");
        return save(events, merge({ ...event }, { ...change }) as unknown as FakeEvent);
      }
      if (event.status === "cancelled") return fakeError(410, "deleted");
      event.status = "cancelled";
      return [204, null];
    },
  };
}
