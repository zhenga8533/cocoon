/**
 * One resource's savings over time: what is stored, what comes in per second, and how much the
 * storages hold. Savings stop growing at capacity, and capacity grows when storage upgrades
 * finish. Spending happens in time order, as the scheduler commits upgrades.
 */
export class Account {
  private readonly perSecond: number;
  private readonly initialCapacity: number;
  /** Capacity added at a time, sorted by time. */
  private readonly increases: [time: number, amount: number][] = [];
  /** Balance at `time`, the moment of the last spend. */
  private time = 0;
  private balance: number;

  constructor(stored: number, perSecond: number, capacity = Number.POSITIVE_INFINITY) {
    this.perSecond = Math.max(0, perSecond);
    this.initialCapacity = Math.max(0, capacity);
    this.balance = Math.min(Math.max(0, stored), this.initialCapacity);
  }

  /** Storage holding `amount` more from `time` on. */
  addCapacity(time: number, amount: number): void {
    if (amount <= 0) return;
    const at = this.increases.findIndex(([t]) => t > time);
    this.increases.splice(at < 0 ? this.increases.length : at, 0, [time, amount]);
  }

  /** Capacity at `time`, counting increases up to and including it. */
  capacityAt(time: number): number {
    let capacity = this.initialCapacity;
    for (const [t, amount] of this.increases) if (t <= time) capacity += amount;
    return capacity;
  }

  /** The largest amount the storages will ever hold, given the increases known so far. */
  get finalCapacity(): number {
    return this.increases.reduce((sum, [, amount]) => sum + amount, this.initialCapacity);
  }

  /** Savings at `time`, which is no earlier than the last spend. */
  balanceAt(time: number): number {
    let now = this.time;
    let balance = this.balance;
    let capacity = this.capacityAt(now);
    for (const [t, amount] of this.increases) {
      if (t <= now) continue;
      if (t > time) break;
      balance = Math.min(capacity, balance + this.perSecond * (t - now));
      now = t;
      capacity += amount;
    }
    return Math.min(capacity, balance + this.perSecond * (time - now));
  }

  /**
   * The earliest time, no earlier than the last spend, at which the savings reach `amount`;
   * infinity if they never will (no income, or more than the storages hold).
   */
  affordableAt(amount: number): number {
    if (amount <= this.balance) return this.time;
    let now = this.time;
    let balance = this.balance;
    let capacity = this.capacityAt(now);
    const reach = () =>
      capacity >= amount && this.perSecond > 0
        ? now + (amount - balance) / this.perSecond
        : Number.POSITIVE_INFINITY;
    for (const [t, increase] of this.increases) {
      if (t <= now) continue;
      const at = reach();
      if (at <= t) return at;
      balance = Math.min(capacity, balance + this.perSecond * (t - now));
      now = t;
      capacity += increase;
    }
    return reach();
  }

  /** Pays `amount` at `time`, which is no earlier than the last spend. */
  spend(time: number, amount: number): void {
    const at = Math.max(time, this.time);
    this.balance = this.balanceAt(at) - amount;
    this.time = at;
  }
}
