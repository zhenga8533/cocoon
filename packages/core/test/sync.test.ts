import { describe, expect, it } from "vitest";
import { mergeSynced, pruneRemoved, type SyncState } from "../src/sync";

type Item = { updatedAt: number; name: string };
const state = (items: Record<string, Item> = {}, removed: Record<string, number> = {}) =>
  ({ items, removed }) satisfies SyncState<Item>;

describe("mergeSynced", () => {
  it("keeps both devices' items and the newest copy of each", () => {
    const a = state({ x: { updatedAt: 1, name: "old" }, y: { updatedAt: 5, name: "y" } });
    const b = state({ x: { updatedAt: 3, name: "new" }, z: { updatedAt: 2, name: "z" } });
    const merged = mergeSynced(a, b);
    expect(merged.items).toEqual({
      x: { updatedAt: 3, name: "new" },
      y: { updatedAt: 5, name: "y" },
      z: { updatedAt: 2, name: "z" },
    });
    expect(mergeSynced(b, a)).toEqual(merged);
    expect(mergeSynced(merged, a)).toEqual(merged);
  });

  it("lets a removal beat older edits, and newer edits beat a removal", () => {
    const edited = state({ x: { updatedAt: 1, name: "x" }, y: { updatedAt: 9, name: "y" } });
    const removed = state({}, { x: 5, y: 5 });
    const merged = mergeSynced(edited, removed);
    expect(merged.items).toEqual({ y: { updatedAt: 9, name: "y" } });
    expect(merged.removed).toEqual({ x: 5 });
  });

  it("removes on a tie, and settles equal times the same way on both sides", () => {
    expect(mergeSynced(state({ x: { updatedAt: 5, name: "x" } }), state({}, { x: 5 }))).toEqual(
      state({}, { x: 5 }),
    );
    const a = state({ x: { updatedAt: 5, name: "a" } });
    const b = state({ x: { updatedAt: 5, name: "b" } });
    expect(mergeSynced(a, b)).toEqual(mergeSynced(b, a));
  });

  it("keeps its own copy when the other only has its keys in another order", () => {
    const mine = { updatedAt: 5, a: { x: 1, y: 2 } };
    const theirs = { a: { y: 2, x: 1 }, updatedAt: 5 };
    const merged = mergeSynced(
      { items: { v: mine }, removed: {} },
      { items: { v: theirs }, removed: {} },
    );
    expect(merged.items.v).toBe(mine);
  });
});

describe("pruneRemoved", () => {
  it("forgets old removals", () => {
    expect(pruneRemoved(state({}, { old: 1, recent: 90 }), 20, 100).removed).toEqual({
      recent: 90,
    });
  });
});
