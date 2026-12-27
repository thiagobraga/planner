import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockQuery = vi.fn();
const mockClientQuery = vi.fn();
const mockRelease = vi.fn();
const mockConnect = vi.fn().mockResolvedValue({
  query: mockClientQuery,
  release: mockRelease,
});

vi.mock("../../db/pool.js", () => ({
  default: {
    query: (...args: unknown[]) => mockQuery(...args),
    connect: () => mockConnect(),
    end: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../../services/passwordService.js", () => ({
  validatePassword: vi.fn((pw: string) => pw),
  hashPassword: vi.fn().mockResolvedValue("$argon2id$mocked"),
}));

vi.mock("uuid", () => ({
  v4: vi.fn().mockReturnValue("fixed-uuid"),
}));

const mockReadFileSync = vi.hoisted(() => vi.fn());
vi.mock("node:fs", () => ({
  default: {
    readFileSync: mockReadFileSync,
  },
}));

let exitCodeResult = 0;

vi.spyOn(process, "exit").mockImplementation(((code?: string | number | null) => {
  exitCodeResult = typeof code === "number" ? code : 0;
  throw new Error(`process.exit(${code})`);
}) as (code?: string | number | null) => never);

vi.spyOn(console, "log").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

async function runProvision(): Promise<number> {
  exitCodeResult = 0;
  await import("../provisionUser.js");
  await new Promise((resolve) => setTimeout(resolve, 100));
  return exitCodeResult;
}

const unhandledRejectionHandler = vi.fn();
process.on("unhandledRejection", unhandledRejectionHandler);

function setArgs(args: string[]) {
  vi.spyOn(process, "argv", "get").mockReturnValue(["node", "provisionUser.ts", ...args]);
}

function typePassword(line: string) {
  const stdin = {
    setEncoding: vi.fn(),
    on: vi.fn((event: string, cb: (chunk?: string) => void) => {
      if (event === "data") setTimeout(() => cb(line), 0);
      if (event === "end") setTimeout(() => cb(), 10);
      return stdin;
    }),
  };
  Object.defineProperty(process, "stdin", { value: stdin, writable: true });
}

describe("provisionUser CLI", () => {
  beforeEach(() => {
    mockClientQuery.mockReset().mockResolvedValue({ rows: [] });
    mockReadFileSync.mockReset();
    vi.clearAllMocks();
    vi.resetModules();
  });

  afterEach(() => {
    exitCodeResult = 0;
    unhandledRejectionHandler.mockClear();
  });

  const email = ["--email", "admin@test.com"];
  it.each([
    ["no --production flag", [...email, "--password-stdin"], "Refusing to run without --production flag."],
    ["no --email", ["--production", "--password-stdin"], expect.stringContaining("Usage:")],
    [
      "a password on the command line",
      ["--production", ...email, "--password", "secret"],
      "Do not pass passwords as command-line arguments. Use --password-file or --password-stdin.",
    ],
    ["no password source", ["--production", ...email], "Provide --password-file <path> or --password-stdin."],
  ])("refuses %s", async (_name, args, message) => {
    setArgs(args);

    expect(await runProvision()).toBe(1);
    expect(console.error).toHaveBeenCalledWith(message);
    expect(mockClientQuery).not.toHaveBeenCalled();
  });

  const provision = ["--production", ...email];

  it("creates the user with a hashed password, an Inbox and preferences in one transaction", async () => {
    typePassword("MySecurePass123!@#\n");
    setArgs([...provision, "--password-stdin"]);

    expect(await runProvision()).toBe(0);
    const statements = mockClientQuery.mock.calls.map(([sql]) => sql);
    expect(statements[0]).toBe("BEGIN");
    expect(statements.at(-1)).toBe("COMMIT");
    for (const table of ["users", "collections", "preferences", "task_statuses", "labels"]) {
      expect(statements.join()).toContain(`INSERT INTO ${table}`);
    }
    const written = JSON.stringify(mockClientQuery.mock.calls);
    expect(written).toContain("$argon2id$mocked");
    expect(written).not.toContain("MySecurePass123");
  });

  it("reads the password from --password-file", async () => {
    mockReadFileSync.mockReturnValue("MySecurePass123!@#\n");
    setArgs([...provision, "--password-file", "/tmp/pass.txt"]);

    expect(await runProvision()).toBe(0);
    expect(mockReadFileSync).toHaveBeenCalledWith("/tmp/pass.txt", "utf8");
    expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("rolls back and exits on DB failure", async () => {
    mockClientQuery.mockRejectedValueOnce(new Error("Connection lost"));
    typePassword("MySecurePass123!@#\n");
    setArgs([...provision, "--password-stdin"]);

    expect(await runProvision()).toBe(1);
    expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(mockClientQuery).not.toHaveBeenCalledWith("COMMIT");
    expect(console.error).toHaveBeenCalledWith("Failed to provision user:", "Connection lost");
  });
});
