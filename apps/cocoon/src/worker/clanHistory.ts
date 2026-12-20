import { DurableObject } from "cloudflare:workers";
import type { ClanWar, RaidSeason } from "@cocoon/coc-api";
import { parseApiTime } from "@cocoon/core";

/** Wars and raid weekends to answer with: about two years of wars, a year of weekends. */
const WAR_LIMIT = 150;
const RAID_LIMIT = 52;

/** What a clan's history holds, newest first. */
export interface StoredHistory {
  wars: ClanWar[];
  raids: RaidSeason[];
  /** Whether the clan's war log was private when last asked, so wars can't be recorded. */
  warLogPrivate: boolean;
}

/**
 * One clan's history: its wars and raid weekends as the scheduled job saw them, kept past what
 * the official API holds. One instance per clan tag, with SQLite storage.
 */
export class ClanHistory extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS wars (
        id TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        start_time INTEGER NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS raids (
        id TEXT PRIMARY KEY,
        start_time INTEGER NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
  }

  /**
   * Saves a war under its preparation time, replacing what was saved before as it goes on. A war
   * already saved as over is never replaced by an earlier picture of it.
   */
  recordWar(war: ClanWar, now = Date.now()): boolean {
    const id = war.preparationStartTime;
    const start = parseApiTime(war.startTime ?? war.preparationStartTime);
    if (!id || start === undefined || !war.clan) return false;
    const saved = this.sql
      .exec<{ state: string }>("SELECT state FROM wars WHERE id = ?", id)
      .toArray()[0];
    if (saved?.state === "warEnded" && war.state !== "warEnded") return false;
    this.sql.exec(
      `INSERT INTO wars (id, state, start_time, data, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET state = excluded.state, data = excluded.data,
         updated_at = excluded.updated_at`,
      id,
      war.state,
      start,
      JSON.stringify(war),
      now,
    );
    return true;
  }

  /** Saves raid weekends under their start time, replacing older pictures of the same weekend. */
  recordRaids(seasons: readonly RaidSeason[], now = Date.now()): number {
    let saved = 0;
    for (const season of seasons) {
      const start = parseApiTime(season.startTime);
      if (start === undefined) continue;
      this.sql.exec(
        `INSERT INTO raids (id, start_time, data, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        season.startTime,
        start,
        JSON.stringify(season),
        now,
      );
      saved++;
    }
    return saved;
  }

  setWarLogPrivate(value: boolean): void {
    this.sql.exec(
      "INSERT INTO meta (key, value) VALUES ('warLogPrivate', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      value ? "1" : "0",
    );
  }

  history(): StoredHistory {
    const wars = this.sql
      .exec<{ data: string }>("SELECT data FROM wars ORDER BY start_time DESC LIMIT ?", WAR_LIMIT)
      .toArray()
      .map((row) => JSON.parse(row.data) as ClanWar);
    const raids = this.sql
      .exec<{ data: string }>("SELECT data FROM raids ORDER BY start_time DESC LIMIT ?", RAID_LIMIT)
      .toArray()
      .map((row) => JSON.parse(row.data) as RaidSeason);
    const flag = this.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'warLogPrivate'")
      .toArray()[0];
    return { wars, raids, warLogPrivate: flag?.value === "1" };
  }
}

/** The history of the clan with this (normalised) tag. */
export const clanHistory = (env: Env, tag: string) =>
  env.CLAN_HISTORY.get(env.CLAN_HISTORY.idFromName(tag));
