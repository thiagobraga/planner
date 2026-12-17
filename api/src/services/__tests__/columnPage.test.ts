import { describe, it, expect } from "vitest";
import { DEFAULT_COLUMN_LIMIT, pageColumns } from "../columnPage.js";

interface Row {
  id: string;
  parentTaskId: string | null;
  column: string | null;
  order: number;
}

const row = (id: string, order: number, column: string | null = "a", parentTaskId: string | null = null): Row => ({
  id,
  order,
  column,
  parentTaskId,
});

const page = (rows: Row[], limits: Record<string, number> = {}) =>
  pageColumns(rows, { keyOf: (r) => r.column, compare: (x, y) => x.order - y.order, limits });

const ids = (rows: Row[]) => rows.map((r) => r.id);

describe("pageColumns", () => {
  it("keeps the first cards by compare, in input order", () => {
    const result = page([row("c", 3), row("a", 1), row("b", 2)], { a: 2 });
    expect(ids(result.rows)).toEqual(["a", "b"]);
    expect(result.columnTotals).toEqual({ a: 3 });
  });

  it("limits each column separately and defaults to 10", () => {
    const rows = [
      ...Array.from({ length: 12 }, (_, i) => row(`a${i}`, i)),
      row("b0", 0, "b"),
      row("b1", 1, "b"),
    ];
    const result = page(rows, { b: 1 });
    expect(result.rows.filter((r) => r.column === "a")).toHaveLength(DEFAULT_COLUMN_LIMIT);
    expect(ids(result.rows.filter((r) => r.column === "b"))).toEqual(["b0"]);
    expect(result.columnTotals).toEqual({ a: 12, b: 2 });
  });

  it("moves descendants with their top-level card and never counts them", () => {
    const rows = [
      row("grandchild", 0, "a", "child"),
      row("kept", 1),
      row("cut", 2),
      row("child", 0, "b", "kept"),
      row("cut-child", 0, "a", "cut"),
    ];
    const result = page(rows, { a: 1 });
    expect(ids(result.rows)).toEqual(["grandchild", "kept", "child"]);
    expect(result.columnTotals).toEqual({ a: 2 });
  });

  it("always keeps rows with no column and orphaned subtasks", () => {
    const rows = [row("first", 1), row("none", 9, null), row("orphan", 9, "a", "missing")];
    const result = page(rows, { a: 0 });
    expect(ids(result.rows)).toEqual(["none", "orphan"]);
    expect(result.columnTotals).toEqual({ a: 1 });
  });
});
