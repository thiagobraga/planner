import { describe, it, expect, vi, beforeEach } from "vitest";
import { migrate } from "../migrate.js";

/** Statements sent to the database, in order, each with its first parameter. */
let ran: string[];
let applied: string[];
let failOn: string | undefined;

const run = async (sql: string, params?: unknown[]) => {
  const statement = params ? `${sql.trim()} ${params[0]}` : sql.trim();
  ran.push(statement);
  if (statement === failOn) throw new Error("SQL error");
  return { rows: statement.startsWith("SELECT filename") ? applied.map((filename) => ({ filename })) : [] };
};

vi.mock("../pool.js", () => ({
  default: {
    query: (sql: string, params?: unknown[]) => run(sql, params),
    connect: async () => ({ query: run, release: () => {} }),
    end: async () => {},
  },
}));

const mockReaddirSync = vi.hoisted(() => vi.fn());
const mockReadFileSync = vi.hoisted(() => vi.fn());

vi.mock("node:fs", () => ({
  default: {
    readdirSync: mockReaddirSync,
    readFileSync: mockReadFileSync,
  },
  readdirSync: mockReaddirSync,
  readFileSync: mockReadFileSync,
}));

describe("migrate", () => {
  beforeEach(() => {
    ran = [];
    applied = [];
    failOn = undefined;
    // Out of order, to prove they run sorted.
    mockReaddirSync.mockReturnValue(["002_b.sql", "001_a.sql"]);
    mockReadFileSync.mockImplementation((path: string) => `SQL ${path.split("/").pop()}`);
    vi.spyOn(console, "log").mockReturnValue(undefined);
    vi.spyOn(console, "error").mockReturnValue(undefined);
  });

  const changes = () => ran.filter((s) => /^(BEGIN|SQL|INSERT|COMMIT|ROLLBACK)/.test(s));
  const applying = (file: string) => [
    "BEGIN",
    `SQL ${file}`,
    `INSERT INTO schema_migrations (filename) VALUES ($1) ${file}`,
    "COMMIT",
  ];

  it("applies pending migrations in order, recording each in its own transaction", async () => {
    await migrate();

    expect(changes()).toEqual([...applying("001_a.sql"), ...applying("002_b.sql")]);
  });

  it("skips already-applied migrations", async () => {
    applied = ["001_a.sql"];

    await migrate();

    expect(changes()).toEqual(applying("002_b.sql"));
  });

  it("rolls back a failing migration and runs none after it", async () => {
    failOn = "SQL 001_a.sql";

    await expect(migrate()).rejects.toThrow("SQL error");

    expect(changes()).toEqual(["BEGIN", "SQL 001_a.sql", "ROLLBACK"]);
  });
});
