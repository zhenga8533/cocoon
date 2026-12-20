import { DurableObject } from "cloudflare:workers";
import type { ClanWar, LeagueGroup, RaidSeason } from "@cocoon/coc-api";
import {
  type ActivityCounters,
  type ActivityDay,
  clanGamesPoints,
  counterGain,
  dayKey,
  donationSeasons,
  latestClanGames,
  mergeCounters,
  parseApiTime,
  playedBetween,
} from "@cocoon/core";
import type { MemberActivity } from "../shared/activity";
import type { HistoryLeague } from "../shared/history";
import type { LeagueWarScore } from "../shared/league";
import { leagueSummary, leagueWarScore, leagueWarTags, settledState } from "./league";

/** Wars and raid weekends to answer with: about two years of wars, a year of weekends. */
const WAR_LIMIT = 150;
const RAID_LIMIT = 52;
/** Two years of league seasons. */
const LEAGUE_LIMIT = 24;

/** Days of member looks kept: a little over a year. */
const DAYS_KEPT = 400;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back the Capital Gold column and the list of leavers reach. */
const RECENT_DAYS = 30;

/** A member as the clan's member list shows them, with their counters. */
export interface MemberLook {
  tag: string;
  name: string;
  role?: string | undefined;
  townHallLevel?: number | undefined;
  counters: ActivityCounters;
}

/** One recorded league season in full: its group, league and every recorded war by tag. */
export interface StoredLeague {
  group: LeagueGroup;
  league?: string | undefined;
  wars: [string, ClanWar][];
}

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
      CREATE TABLE IF NOT EXISTS league_seasons (
        season TEXT PRIMARY KEY,
        league TEXT,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS league_wars (
        war_tag TEXT PRIMARY KEY,
        season TEXT NOT NULL,
        state TEXT NOT NULL,
        end_time INTEGER,
        score TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS league_wars_season ON league_wars (season);
      CREATE TABLE IF NOT EXISTS members (
        tag TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT,
        town_hall INTEGER,
        first_seen INTEGER NOT NULL,
        left_at INTEGER,
        active_at INTEGER,
        counters TEXT NOT NULL,
        profile_at INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS member_days (
        tag TEXT NOT NULL,
        day TEXT NOT NULL,
        counters TEXT NOT NULL,
        PRIMARY KEY (tag, day)
      );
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

  /**
   * Saves the clan's league group for its season, replacing the last picture of it. Says whether
   * the season is new, so the league it's fought in can be noted while it's still the same.
   */
  recordLeagueGroup(group: LeagueGroup, now = Date.now()): boolean {
    if (!group.season) return false;
    const known =
      this.sql.exec("SELECT 1 FROM league_seasons WHERE season = ?", group.season).toArray()
        .length > 0;
    this.sql.exec(
      `INSERT INTO league_seasons (season, data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (season) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      group.season,
      JSON.stringify(group),
      now,
    );
    return !known;
  }

  setLeagueName(season: string, league: string): void {
    this.sql.exec("UPDATE league_seasons SET league = ? WHERE season = ?", league, season);
  }

  /**
   * The latest season's wars worth fetching, at most `limit`: those never seen, and those not
   * seen finished whose end has passed. A war is fetched about twice a season.
   */
  leagueWarsDue(limit: number, now = Date.now()): { season: string; warTag: string }[] {
    const latest = this.sql
      .exec<{ season: string; data: string }>(
        "SELECT season, data FROM league_seasons ORDER BY season DESC LIMIT 1",
      )
      .toArray()[0];
    if (!latest || limit <= 0) return [];
    const group = JSON.parse(latest.data) as LeagueGroup;
    const seen = new Map(
      this.sql
        .exec<{ war_tag: string; state: string; end_time: number | null }>(
          "SELECT war_tag, state, end_time FROM league_wars WHERE season = ?",
          latest.season,
        )
        .toArray()
        .map((row) => [row.war_tag, row]),
    );
    return leagueWarTags(group)
      .filter((warTag) => {
        const war = seen.get(warTag);
        return !war || (war.state !== "warEnded" && war.end_time !== null && war.end_time <= now);
      })
      .slice(0, limit)
      .map((warTag) => ({ season: latest.season, warTag }));
  }

  /** Saves one war of a league season. A war saved as over is never replaced by an earlier one. */
  recordLeagueWar(season: string, warTag: string, war: ClanWar, now = Date.now()): boolean {
    const saved = this.sql
      .exec<{ state: string }>("SELECT state FROM league_wars WHERE war_tag = ?", warTag)
      .toArray()[0];
    if (saved?.state === "warEnded" && war.state !== "warEnded") return false;
    this.sql.exec(
      `INSERT INTO league_wars (war_tag, season, state, end_time, score, data, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (war_tag) DO UPDATE SET state = excluded.state, end_time = excluded.end_time,
         score = excluded.score, data = excluded.data, updated_at = excluded.updated_at`,
      warTag,
      season,
      war.state,
      parseApiTime(war.endTime) ?? null,
      JSON.stringify(leagueWarScore(warTag, war)),
      JSON.stringify(war),
      now,
    );
    return true;
  }

  /** The recorded seasons in a line each, newest first, as seen from the clan `clanTag`. */
  leagueSeasons(clanTag: string, now = Date.now()): HistoryLeague[] {
    const seasons = this.sql
      .exec<{ season: string; league: string | null; data: string }>(
        "SELECT season, league, data FROM league_seasons ORDER BY season DESC LIMIT ?",
        LEAGUE_LIMIT,
      )
      .toArray();
    return seasons.map((row) => {
      const group = JSON.parse(row.data) as LeagueGroup;
      const wars = this.sql
        .exec<{ score: string; end_time: number | null }>(
          "SELECT score, end_time FROM league_wars WHERE season = ?",
          row.season,
        )
        .toArray()
        .map((war) => {
          const score = JSON.parse(war.score) as LeagueWarScore;
          const ended = war.end_time !== null && war.end_time <= now;
          return ended && score.state === "inWar" ? { ...score, state: "warEnded" } : score;
        });
      return leagueSummary(
        { ...group, season: row.season },
        wars,
        clanTag,
        row.league ?? undefined,
      );
    });
  }

  /** One recorded season in full, its wars settled as of `now`; null if it wasn't recorded. */
  leagueSeason(season: string, now = Date.now()): StoredLeague | null {
    const row = this.sql
      .exec<{ league: string | null; data: string }>(
        "SELECT league, data FROM league_seasons WHERE season = ?",
        season,
      )
      .toArray()[0];
    if (!row) return null;
    const wars = this.sql
      .exec<{ war_tag: string; data: string }>(
        "SELECT war_tag, data FROM league_wars WHERE season = ?",
        season,
      )
      .toArray()
      .map((war): [string, ClanWar] => {
        const data = JSON.parse(war.data) as ClanWar;
        return [war.war_tag, { ...data, state: settledState(data.state, data.endTime, now) }];
      });
    return {
      group: JSON.parse(row.data) as LeagueGroup,
      ...(row.league ? { league: row.league } : {}),
      wars,
    };
  }

  /**
   * Saves a look at the clan's member list: who's in it, who left, and each member's counters.
   * A member whose counters rose since the last look played in between.
   */
  recordMembers(members: readonly MemberLook[], now = Date.now()): void {
    const present = new Set(members.map((m) => m.tag));
    for (const row of this.sql
      .exec<{ tag: string }>("SELECT tag FROM members WHERE left_at IS NULL")
      .toArray()) {
      if (!present.has(row.tag)) {
        this.sql.exec("UPDATE members SET left_at = ? WHERE tag = ?", now, row.tag);
      }
    }
    for (const member of members) this.look(member, now);
    this.sql.exec("DELETE FROM member_days WHERE day < ?", dayKey(now - DAYS_KEPT * DAY_MS));
  }

  /** Current members whose profiles were last read longest ago, and over `maxAge` ago. */
  profilesDue(limit: number, maxAge: number, now = Date.now()): string[] {
    if (limit <= 0) return [];
    return this.sql
      .exec<{ tag: string }>(
        "SELECT tag FROM members WHERE left_at IS NULL AND profile_at <= ? ORDER BY profile_at LIMIT ?",
        now - maxAge,
        limit,
      )
      .toArray()
      .map((row) => row.tag);
  }

  /** Saves a look at one member's profile. */
  recordProfile(member: MemberLook, now = Date.now()): void {
    if (!this.look(member, now, false)) return;
    this.sql.exec("UPDATE members SET profile_at = ? WHERE tag = ?", now, member.tag);
  }

  /** The clan's current members as seen from their looks, and those who left lately. */
  activity(now = Date.now()): {
    members: MemberActivity[];
    left: { tag: string; name: string; leftAt: string }[];
  } {
    const rows = this.sql
      .exec<{
        tag: string;
        name: string;
        role: string | null;
        town_hall: number | null;
        first_seen: number;
        left_at: number | null;
        active_at: number | null;
        counters: string;
      }>("SELECT * FROM members")
      .toArray();
    const games = latestClanGames(now);
    const since = dayKey(now - RECENT_DAYS * DAY_MS);
    // Enough days for last season's donations, the last Clan Games and a month of Capital Gold.
    const from = dayKey(now - 75 * DAY_MS);
    const members: MemberActivity[] = [];
    for (const row of rows) {
      if (row.left_at !== null) continue;
      const days = this.sql
        .exec<{ day: string; counters: string }>(
          "SELECT day, counters FROM member_days WHERE tag = ? AND day >= ? ORDER BY day",
          row.tag,
          from,
        )
        .toArray()
        .map((d): ActivityDay => ({ day: d.day, counters: JSON.parse(d.counters) }));
      const counters = JSON.parse(row.counters) as ActivityCounters;
      const seasons = donationSeasons(days);
      const previous = seasons.length > 1 ? seasons.at(-2) : undefined;
      const capital = counterGain(days, "capitalContributions", since);
      members.push({
        tag: row.tag,
        name: row.name,
        ...(row.role ? { role: row.role } : {}),
        ...(row.town_hall ? { townHallLevel: row.town_hall } : {}),
        firstSeen: new Date(row.first_seen).toISOString(),
        activeAt: row.active_at === null ? null : new Date(row.active_at).toISOString(),
        donations: counters.donations ?? 0,
        received: counters.donationsReceived ?? 0,
        lastSeason: previous
          ? { donations: previous.donations, received: previous.received }
          : null,
        clanGames: clanGamesPoints(days, games.month),
        capital: capital ? { gold: capital.gain, from: capital.from } : null,
      });
    }
    const left = rows
      .filter((row) => row.left_at !== null && row.left_at >= now - RECENT_DAYS * DAY_MS)
      .sort((a, b) => (b.left_at ?? 0) - (a.left_at ?? 0))
      .map((row) => ({
        tag: row.tag,
        name: row.name,
        leftAt: new Date(row.left_at ?? now).toISOString(),
      }));
    return { members, left };
  }

  /**
   * Merges a look into what's known of a member and today's row. With `join`, a member not seen
   * before (or back after leaving) is taken in; without, only known members are updated.
   */
  private look(member: MemberLook, now: number, join = true): boolean {
    const saved = this.sql
      .exec<{ counters: string; left_at: number | null }>(
        "SELECT counters, left_at FROM members WHERE tag = ?",
        member.tag,
      )
      .toArray()[0];
    if (!saved && !join) return false;
    const before = saved ? (JSON.parse(saved.counters) as ActivityCounters) : {};
    const counters = mergeCounters(before, member.counters);
    if (!saved) {
      this.sql.exec(
        `INSERT INTO members (tag, name, role, town_hall, first_seen, counters)
         VALUES (?, ?, ?, ?, ?, ?)`,
        member.tag,
        member.name,
        member.role ?? null,
        member.townHallLevel ?? null,
        now,
        JSON.stringify(counters),
      );
    } else {
      const played = playedBetween(before, member.counters);
      this.sql.exec(
        `UPDATE members SET name = ?, role = COALESCE(?, role), town_hall = COALESCE(?, town_hall),
           counters = ?, active_at = CASE WHEN ? THEN ? ELSE active_at END,
           left_at = CASE WHEN ? THEN NULL ELSE left_at END
         WHERE tag = ?`,
        member.name,
        member.role ?? null,
        member.townHallLevel ?? null,
        JSON.stringify(counters),
        played ? 1 : 0,
        now,
        join ? 1 : 0,
        member.tag,
      );
    }
    this.sql.exec(
      `INSERT INTO member_days (tag, day, counters) VALUES (?, ?, ?)
       ON CONFLICT (tag, day) DO UPDATE SET counters = excluded.counters`,
      member.tag,
      dayKey(now),
      JSON.stringify(counters),
    );
    return true;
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
