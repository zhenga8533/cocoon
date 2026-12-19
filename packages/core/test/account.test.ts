import { describe, expect, it } from "vitest";
import { Account } from "../src/account";

describe("Account", () => {
  it("saves without limit when there is no capacity", () => {
    const account = new Account(100, 10);
    expect(account.balanceAt(50)).toBe(600);
    expect(account.affordableAt(100)).toBe(0);
    expect(account.affordableAt(1_100)).toBe(100);
  });

  it("spends in time order", () => {
    const account = new Account(0, 10);
    account.spend(100, 600);
    expect(account.balanceAt(100)).toBe(400);
    expect(account.affordableAt(1_000)).toBe(160);
  });

  it("stops saving at capacity", () => {
    const account = new Account(0, 10, 500);
    expect(account.balanceAt(1_000)).toBe(500);
    expect(account.affordableAt(500)).toBe(50);
    // Spending after the storages filled starts again from full.
    account.spend(1_000, 300);
    expect(account.balanceAt(1_000)).toBe(200);
    expect(account.balanceAt(1_010)).toBe(300);
  });

  it("can't afford more than the storages hold until they grow", () => {
    const account = new Account(0, 10, 500);
    expect(account.affordableAt(800)).toBe(Number.POSITIVE_INFINITY);
    account.addCapacity(200, 500);
    // Full (500) by t=50 and stuck there until t=200, then 300 more at 10/s.
    expect(account.affordableAt(800)).toBe(230);
    expect(account.balanceAt(150)).toBe(500);
    expect(account.balanceAt(230)).toBe(800);
    expect(account.finalCapacity).toBe(1_000);
  });

  it("starts from what is stored, never above capacity", () => {
    expect(new Account(900, 0, 500).balanceAt(0)).toBe(500);
    expect(new Account(400, 0).affordableAt(500)).toBe(Number.POSITIVE_INFINITY);
  });
});
