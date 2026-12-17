import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { addDaysISO, getInboxView, getCollectionView } from "../../services/viewService.js";
import { getDailyView } from "../../services/dailyService.js";
import { searchEntities } from "../../services/searchService.js";
import { evaluateTaskFilter } from "../../services/filterService.js";
import { parseFilter } from "../../parsers/filterParser.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { formatStatusLabel } from "../format.js";
import { offsetArg, renderTaskGroups } from "../listing.js";
import { resolveCollection, todayFor, ToolInputError } from "../resolve.js";
import { getUserTimezone, runTool } from "../toolkit.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const NO_NAMES = new Map<string, string>();

export function registerViewTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "get_today",
    {
      title: "Today",
      description: "Overdue tasks plus everything due today, in the user's timezone. Start here for 'what's on my plate'.",
      inputSchema: { offset: offsetArg },
      annotations: READ_ONLY,
    },
    ({ offset }) =>
      runTool(async () => {
        const today = todayFor(await getUserTimezone(ctx.userId), ctx.now());
        // Daily tasks carry their collection name, so no name map is needed.
        const view = await getDailyView(ctx.userId, today, today, ctx.now());
        const due = view.days[0]!.tasks;
        const listed = await renderTaskGroups([
          { heading: `Overdue (${view.overdue.length}):`, tasks: view.overdue, empty: "Nothing overdue." },
          { heading: `Due today (${due.length}):`, tasks: due, empty: "Nothing due today." },
        ], NO_NAMES, offset);
        return `Today is ${view.today}.\n${listed}`;
      }),
  );

  server.registerTool(
    "get_upcoming",
    {
      title: "Upcoming",
      description: "Tasks due over the next N days (default 7, max 30), grouped by day. Days with nothing due are skipped.",
      inputSchema: { days: z.number().int().min(1).max(30).default(7), offset: offsetArg },
      annotations: READ_ONLY,
    },
    ({ days, offset }) =>
      runTool(async () => {
        const today = todayFor(await getUserTimezone(ctx.userId), ctx.now());
        const view = await getDailyView(ctx.userId, today, addDaysISO(today, days - 1), ctx.now());
        const groups = view.days.map((day) => ({ heading: `${day.date}:`, tasks: day.tasks.filter((t) => !t.isCompleted) }));
        return (await renderTaskGroups(groups, NO_NAMES, offset)) || `Nothing due in the next ${days} days.`;
      }),
  );

  server.registerTool(
    "get_inbox",
    {
      title: "Inbox",
      description: "Tasks in the Inbox that have not been filed into a collection yet.",
      inputSchema: { offset: offsetArg },
      annotations: READ_ONLY,
    },
    ({ offset }) =>
      runTool(async () => {
        const view = await getInboxView(ctx.userId, ctx.now());
        return renderTaskGroups([{ tasks: view.tasks, empty: "Inbox is empty." }], NO_NAMES, offset);
      }),
  );

  server.registerTool(
    "get_collection",
    {
      title: "Collection",
      description: "Tasks and their statuses in one collection, grouped by section. Accepts a collection name or id (see list_collections).",
      inputSchema: { collection: z.string().min(1).describe("Collection name or id"), offset: offsetArg },
      annotations: READ_ONLY,
    },
    ({ collection, offset }) =>
      runTool(async () => {
        const ref = await resolveCollection(ctx.userId, collection);
        const view = await getCollectionView(ctx.userId, ref.id, ctx.now());
        const statusNames = new Map(view.statuses.map(({ id, name }) => [id, name]));
        const groups = [{ id: null as string | null, name: "No section" }, ...view.sections.map((s: { id: string; name: string }) => ({ id: s.id as string | null, name: s.name }))];
        const taskGroups = groups.map((group) => ({
          heading: `${group.name}${group.id ? ` (section id:${group.id})` : ""}:`,
          tasks: view.tasks
            .filter((t) => (t.sectionId ?? null) === group.id)
            .map((task) => ({ ...task, statusName: task.statusId ? statusNames.get(task.statusId) ?? null : null })),
        }));
        const listed = await renderTaskGroups(taskGroups, NO_NAMES, offset);
        return `Collection "${view.collection.name}" (id:${view.collection.id}):\n${listed || "No tasks."}`;
      }),
  );

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Case-insensitive text search across task titles and notes, collection names and label names. Task results include their status.",
      inputSchema: { query: z.string().min(2).max(200) },
      annotations: READ_ONLY,
    },
    ({ query }) =>
      runTool(async () => {
        const results = await searchEntities(ctx.userId, query);
        const block = (title: string, items: { id: string; text: string; statusName?: string | null }[]) =>
          items.length === 0 ? [] : [
            `${title}:`,
            ...items.map(({ id, text, statusName }) => [
              `- ${text}`,
              ...(statusName === undefined ? [] : [formatStatusLabel(statusName)]),
              `id:${id}`,
            ].join(" · ")),
          ];
        const lines = [
          ...block("Tasks", results.tasks),
          ...block("Collections", results.collections),
          ...block("Labels", results.labels),
        ];
        return lines.length > 0 ? lines.join("\n") : `No results for "${query}".`;
      }),
  );

  server.registerTool(
    "filter_tasks",
    {
      title: "Filter tasks",
      description: [
        "Run a filter query over all tasks the user can see. Syntax:",
        "#Collection, status:Ideas, @label, p1..p4, today, overdue, no date, due: YYYY-MM-DD, due before: YYYY-MM-DD,",
        'due after: YYYY-MM-DD, assigned to: me, "quoted text". Combine with & (and), | (or), ! (not) and parentheses.',
        'Status names match exactly, ignoring case. Quote names with spaces: status:"A fazer".',
        "Example: #bulletplanner.org & status:Ideas",
      ].join(" "),
      inputSchema: { query: z.string().min(1).max(500), offset: offsetArg },
      annotations: READ_ONLY,
    },
    ({ query, offset }) =>
      runTool(async () => {
        let expr;
        try {
          expr = parseFilter(query);
        } catch (err) {
          throw new ToolInputError(`Invalid filter: ${(err as Error).message}`);
        }
        const today = todayFor(await getUserTimezone(ctx.userId), ctx.now());
        const tasks = await evaluateTaskFilter(ctx.userId, expr, today);
        return renderTaskGroups([{ tasks, empty: "No tasks match." }], NO_NAMES, offset);
      }),
  );
}
