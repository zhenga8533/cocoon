import { DurableObject } from "cloudflare:workers";

/** How long a session lasts without use. Each use within the last half renews it. */
export const SESSION_SECONDS = 90 * 24 * 60 * 60;

export interface Session {
  tag: string;
  name: string;
  expiresAt: number;
}

/**
 * The app's one directory of accounts: sign-in sessions and attempt counters, in the Durable
 * Object's SQLite storage. Sessions are stored by a hash of their token, so the storage alone
 * can't sign anyone in.
 */
export class Directory extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        tag TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_by_tag ON sessions (tag);
      CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tracked_clans (
        tag TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL,
        polled_at INTEGER NOT NULL DEFAULT 0,
        raids_polled_at INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS attempts_by_key ON attempts (key, at);
    `);
  }

  /** Starts a session for a player who proved they own the account; returns its secret token. */
  async createSession(
    tag: string,
    name: string,
    now = Date.now(),
  ): Promise<{ token: string; expiresAt: number }> {
    const token = randomToken();
    const expiresAt = now + SESSION_SECONDS * 1000;
    // Sessions left to run out are never asked for again, so they're cleared here.
    this.sql.exec("DELETE FROM sessions WHERE expires_at <= ?", now);
    this.sql.exec(
      "INSERT INTO sessions (id, tag, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      await hashToken(token),
      tag,
      name,
      now,
      expiresAt,
    );
    return { token, expiresAt };
  }

  /** The session a token belongs to, renewed when past half its life; null when unknown or over. */
  async session(token: string, now = Date.now()): Promise<Session | null> {
    const id = await hashToken(token);
    const row = this.sql
      .exec<{ tag: string; name: string; expires_at: number }>(
        "SELECT tag, name, expires_at FROM sessions WHERE id = ?",
        id,
      )
      .toArray()[0];
    if (!row) return null;
    if (row.expires_at <= now) {
      this.sql.exec("DELETE FROM sessions WHERE id = ?", id);
      return null;
    }
    let expiresAt = row.expires_at;
    if (expiresAt - now < (SESSION_SECONDS * 1000) / 2) {
      expiresAt = now + SESSION_SECONDS * 1000;
      this.sql.exec("UPDATE sessions SET expires_at = ? WHERE id = ?", expiresAt, id);
    }
    return { tag: row.tag, name: row.name, expiresAt };
  }

  async endSession(token: string): Promise<void> {
    this.sql.exec("DELETE FROM sessions WHERE id = ?", await hashToken(token));
  }

  /** Starts recording a clan's history; a clan already recorded keeps its start. */
  trackClan(tag: string, now = Date.now()): number {
    this.sql.exec(
      "INSERT INTO tracked_clans (tag, added_at) VALUES (?, ?) ON CONFLICT (tag) DO NOTHING",
      tag,
      now,
    );
    return this.trackedSince(tag) ?? now;
  }

  /** When Cocoon started recording the clan, or null when it doesn't. */
  trackedSince(tag: string): number | null {
    return (
      this.sql
        .exec<{ added_at: number }>("SELECT added_at FROM tracked_clans WHERE tag = ?", tag)
        .toArray()[0]?.added_at ?? null
    );
  }

  /**
   * Up to `limit` tracked clans not visited for `interval` ms, longest waiting first, marked as
   * visited now. Raids change slowly, so they are due once every `raidInterval` ms.
   */
  dueClans(limit: number, interval: number, raidInterval: number, now = Date.now()): DueClan[] {
    const rows = this.sql
      .exec<{ tag: string; raids_polled_at: number }>(
        "SELECT tag, raids_polled_at FROM tracked_clans WHERE polled_at <= ? ORDER BY polled_at LIMIT ?",
        now - interval,
        limit,
      )
      .toArray();
    return rows.map((row) => {
      const raidsDue = row.raids_polled_at <= now - raidInterval;
      this.sql.exec(
        "UPDATE tracked_clans SET polled_at = ?, raids_polled_at = ? WHERE tag = ?",
        now,
        raidsDue ? now : row.raids_polled_at,
        row.tag,
      );
      return { tag: row.tag, raidsDue };
    });
  }

  /**
   * Counts an attempt under `key` and says whether it is within `limit` attempts per `windowMs`.
   * Attempts over the limit still count, so hammering doesn't reopen the window.
   */
  allowAttempt(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    this.sql.exec("DELETE FROM attempts WHERE at <= ?", now - windowMs);
    const count = this.sql
      .exec<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE key = ?", key)
      .one().n;
    this.sql.exec("INSERT INTO attempts (key, at) VALUES (?, ?)", key, now);
    return count < limit;
  }
}

/** A tracked clan due a visit from the scheduled job, and whether its raids are due too. */
export interface DueClan {
  tag: string;
  raidsDue: boolean;
}
/** The one Directory instance. */
export const directory = (env: Env) => env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
