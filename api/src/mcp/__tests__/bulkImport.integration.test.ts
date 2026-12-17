import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const rootOf = (text: string) => /parent id:([0-9a-f-]{36})/.exec(text)![1]!;
const card = async (id: string) =>
  (await pool.query(
    `SELECT t.*, to_char(t.due_date, 'YYYY-MM-DD') AS due, sec.name AS section, st.name AS status FROM tasks t
     LEFT JOIN sections sec ON sec.id = t.section_id LEFT JOIN task_statuses st ON st.id = t.status_id WHERE t.id = $1`,
    [id],
  )).rows[0];
const children = async (id: string) =>
  (await pool.query("SELECT t.*, sec.name AS section FROM tasks t LEFT JOIN sections sec ON sec.id = t.section_id WHERE parent_task_id = $1", [id])).rows;
const taskCount = async () => (await pool.query("SELECT id FROM tasks WHERE user_id = $1", [h.state.userId])).rowCount;

async function agentInWork() {
  const agent = await h.connect();
  await h.ok(agent, "create_collection", { name: "Work" });
  await h.ok(agent, "create_section", { collection: "Work", name: "Shipped" });
  await h.ok(agent, "create_status", { collection: "Work", name: "Done" });
  await h.ok(agent, "create_status", { collection: "Work", name: "Review" });
  return agent;
}

const spec = (name: string, extra: object = {}) => ({
  source_path: `.specs/${name}`, title: name, plan: `# ${name}\n\n- [ ] first\n- [x] second\n`, ...extra,
});

describe("MCP import with card fields", () => {
  it("sets due date, section and status in one call", async () => {
    const agent = await agentInWork();
    const result = await h.ok(agent, "import_markdown", { ...spec("guest"), collection: "Work", due: "2026-12-20", section: "Shipped", status: "Review" });

    const id = rootOf(result);
    expect(await card(id)).toMatchObject({ due: "2026-12-20", section: "Shipped", status: "Review", is_completed: false });
    expect((await children(id)).map((c) => c.section)).toEqual(["Shipped", "Shipped"]);
    expect(result).toContain("section:Shipped");
    expect(result).toContain("status:Review");
    expect(result).toContain("due 2026-12-20");
  });

  it("completes the card and its subtasks when completed", async () => {
    const agent = await agentInWork();
    const id = rootOf(await h.ok(agent, "import_markdown", { ...spec("old"), collection: "Work", completed: true }));

    expect(await card(id)).toMatchObject({ is_completed: true, status: "Done" });
    expect((await children(id)).every((c) => c.is_completed)).toBe(true);
  });

  it("refuses an unknown section, a status from elsewhere and completed with an open status", async () => {
    const agent = await agentInWork();
    for (const extra of [{ section: "Nope" }, { status: "Nope" }, { status: "Review", completed: true }]) {
      expect((await h.call(agent, "import_markdown", { ...spec("bad"), collection: "Work", ...extra })).isError).toBe(true);
    }
    expect(await taskCount()).toBe(0);
  });

  it("splits more than 200 subtasks across numbered cards, and a retry adds nothing", async () => {
    const agent = await agentInWork();
    const plan = `# Big\n\n${Array.from({ length: 450 }, (_, i) => `- [ ] item ${i}`).join("\n")}`;
    const args = { source_path: ".specs/big", title: "Big", plan, collection: "Work" };

    const preview = await h.ok(agent, "import_markdown", { ...args, dry_run: true });
    expect(preview).toContain("3 cards, 450 subtasks");
    const result = await h.ok(agent, "import_markdown", args);
    await h.ok(agent, "import_markdown", args);

    expect(result.match(/parent id:/g)).toHaveLength(3);
    const { rows } = await pool.query("SELECT title FROM tasks WHERE user_id = $1 AND parent_task_id IS NULL ORDER BY title", [h.state.userId]);
    expect(rows.map((r) => r.title)).toEqual(["Big (1/3)", "Big (2/3)", "Big (3/3)"]);
    expect(await taskCount()).toBe(453);
  });
});

async function finished(agent: Awaited<ReturnType<typeof h.connect>>, jobId: string) {
  let report = "";
  await expect.poll(async () => (report = await h.ok(agent, "get_import_job", { job_id: jobId })), { timeout: 10_000 })
    .toContain("finished");
  return report;
}

const jobIn = (text: string) => /job:([0-9a-f-]{36})/.exec(text)![1]!;

describe("MCP background import", () => {
  it("imports many specs and reports created, deduplicated and failed items", async () => {
    const agent = await agentInWork();
    await h.ok(agent, "import_markdown", { ...spec("known"), collection: "Work" });

    const started = await h.ok(agent, "start_import_job", {
      collection: "Work",
      items: [spec("fresh"), spec("known"), spec("broken", { section: "Nope" }), spec("done", { completed: true })],
    });
    const report = await finished(agent, jobIn(started));

    expect(report).toContain("2 created, 1 deduplicated, 1 failed");
    expect(report).toMatch(/failed \.specs\/broken · .*Nope/);
    expect(report).toMatch(/created \.specs\/fresh · id:[0-9a-f-]{36}/);
    expect(await taskCount()).toBe(9);
  });

  it("is hidden from read-only callers and keeps jobs private", async () => {
    const agent = await agentInWork();
    const jobId = jobIn(await h.ok(agent, "start_import_job", { collection: "Work", items: [spec("mine")] }));
    await finished(agent, jobId);

    const reader = await h.connect(["read"]);
    expect((await reader.listTools()).tools.map((t) => t.name)).not.toContain("start_import_job");
    const stranger = await h.connect(["read", "write"], await h.addUser());
    expect((await h.call(stranger, "get_import_job", { job_id: jobId })).isError).toBe(true);
  });
});
