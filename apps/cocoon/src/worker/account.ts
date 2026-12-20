import { DurableObject } from "cloudflare:workers";
import { mergeSynced, pruneRemoved } from "@cocoon/core";
import { MAX_SYNCED_VILLAGES, type SyncedVillage, type VillageSync } from "../shared/villages";

/** How long a removal is kept so that devices which were away still see it. */
const REMOVED_KEEP_MS = 180 * 24 * 60 * 60 * 1000;

/**
 * One signed-in player's synced data: their saved villages. One instance per player tag, with
 * SQLite storage.
 */
export class Account extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS villages (
        id TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS removed_villages (
        id TEXT PRIMARY KEY,
        removed_at INTEGER NOT NULL
      );
    `);
  }

  /** The account's villages, as last synced. */
  villages(): VillageSync {
    const villages = this.sql
      .exec<{ data: string }>("SELECT data FROM villages ORDER BY id")
      .toArray()
      .map((row) => JSON.parse(row.data) as SyncedVillage);
    const removed = Object.fromEntries(
      this.sql
        .exec<{ id: string; removed_at: number }>("SELECT id, removed_at FROM removed_villages")
        .toArray()
        .map((row) => [row.id, row.removed_at]),
    );
    return { villages, removed };
  }

  /**
   * Merges a device's villages into the account's and answers the result, or null when the merge
   * would hold more villages than an account may sync.
   */
  sync(incoming: VillageSync, now = Date.now()): VillageSync | null {
    const stored = this.villages();
    const merged = pruneRemoved(
      mergeSynced(toState(stored), toState(incoming)),
      REMOVED_KEEP_MS,
      now,
    );
    if (Object.keys(merged.items).length > MAX_SYNCED_VILLAGES) return null;
    const before = new Map(stored.villages.map((v) => [v.id, v.updatedAt]));
    this.ctx.storage.transactionSync(() => {
      for (const id of before.keys()) {
        if (!merged.items[id]) this.sql.exec("DELETE FROM villages WHERE id = ?", id);
      }
      for (const village of Object.values(merged.items)) {
        if (before.get(village.id) === village.updatedAt) continue;
        this.sql.exec(
          `INSERT INTO villages (id, updated_at, data) VALUES (?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data`,
          village.id,
          village.updatedAt,
          JSON.stringify(village),
        );
      }
      this.sql.exec("DELETE FROM removed_villages");
      for (const [id, at] of Object.entries(merged.removed)) {
        this.sql.exec("INSERT INTO removed_villages (id, removed_at) VALUES (?, ?)", id, at);
      }
    });
    return fromState(merged);
  }
}

const toState = (sync: VillageSync) => ({
  items: Object.fromEntries(sync.villages.map((v) => [v.id, v])),
  removed: sync.removed,
});

const fromState = (state: ReturnType<typeof toState>): VillageSync => ({
  villages: Object.values(state.items).sort((a, b) => a.id.localeCompare(b.id)),
  removed: state.removed,
});

/** The synced data of the player with this tag. */
export const account = (env: Env, tag: string) => env.ACCOUNT.get(env.ACCOUNT.idFromName(tag));
