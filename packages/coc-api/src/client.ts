import { encodeTag, normalizeTag } from "@cocoon/core";
import {
  Clan,
  ClanSearch,
  type ClanSummary,
  ClanWar,
  LeagueGroup,
  Player,
  type RaidSeason,
  RaidSeasons,
  VerifyTokenResult,
  WarLog,
  type WarLogEntry,
} from "./schemas";

export interface CocClientOptions {
  /** Official API (`https://api.clashofclans.com/v1`) or an IP-whitelisted proxy in front of it. */
  baseUrl: string;
  token: string;
  fetch?: typeof fetch;
}

/** An error from the official API, carrying its HTTP status and `reason` code. */
export class CocApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "CocApiError";
  }
}

export interface CocClient {
  getPlayer(tag: string): Promise<Player>;
  getClan(tag: string): Promise<Clan>;
  /** Clans whose name contains `name` (at least three characters), best matches first. */
  searchClans(name: string, limit?: number): Promise<ClanSummary[]>;
  /** The clan's current war; a private war log answers 403 with reason "accessDenied". */
  getCurrentWar(tag: string): Promise<ClanWar>;
  /** The clan's last wars, newest first. Also 403 when the war log is private. */
  getWarLog(tag: string, limit?: number): Promise<WarLogEntry[]>;
  /** The clan's Clan War League group; 404 with reason "notFound" outside the league. */
  getLeagueGroup(tag: string): Promise<LeagueGroup>;
  /** One league war, by its war tag from the group's rounds. */
  getLeagueWar(warTag: string): Promise<ClanWar>;
  /** The clan's raid weekends, newest first. */
  getRaidSeasons(tag: string, limit?: number): Promise<RaidSeason[]>;
  /**
   * Whether `token` is the player's current API token, shown in the game's settings. It proves
   * the caller can open that account in the game.
   */
  verifyToken(tag: string, token: string): Promise<boolean>;
}

function clanPath(tag: string) {
  return tagPath(tag, "clan");
}

function tagPath(tag: string, kind: string) {
  const normalized = normalizeTag(tag);
  if (!normalized) throw new CocApiError(400, "badRequest", `Invalid ${kind} tag: ${tag}`);
  return encodeTag(normalized);
}

export function createCocClient({ baseUrl, token, fetch = globalThis.fetch }: CocClientOptions) {
  const root = baseUrl.replace(/\/+$/, "");

  async function get(path: string, init: { method?: "POST"; body?: unknown } = {}) {
    const response = await fetch(`${root}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        reason?: string;
        message?: string;
      };
      throw new CocApiError(
        response.status,
        body.reason ?? "unknown",
        body.message ?? `Clash of Clans API returned ${response.status}`,
      );
    }
    return (await response.json()) as unknown;
  }

  return {
    async getPlayer(tag) {
      const normalized = normalizeTag(tag);
      if (!normalized) throw new CocApiError(400, "badRequest", `Invalid player tag: ${tag}`);
      return Player.parse(await get(`/players/${encodeTag(normalized)}`));
    },
    async getClan(tag) {
      const normalized = normalizeTag(tag);
      if (!normalized) throw new CocApiError(400, "badRequest", `Invalid clan tag: ${tag}`);
      return Clan.parse(await get(`/clans/${encodeTag(normalized)}`));
    },
    async getCurrentWar(tag) {
      return ClanWar.parse(await get(`/clans/${clanPath(tag)}/currentwar`));
    },
    async getWarLog(tag, limit = 20) {
      return WarLog.parse(await get(`/clans/${clanPath(tag)}/warlog?limit=${limit}`)).items;
    },
    async getLeagueGroup(tag) {
      return LeagueGroup.parse(await get(`/clans/${clanPath(tag)}/currentwar/leaguegroup`));
    },
    async getLeagueWar(warTag) {
      return ClanWar.parse(await get(`/clanwarleagues/wars/${tagPath(warTag, "war")}`));
    },
    async getRaidSeasons(tag, limit = 10) {
      const path = `/clans/${clanPath(tag)}/capitalraidseasons?limit=${limit}`;
      return RaidSeasons.parse(await get(path)).items;
    },
    async verifyToken(tag, playerToken) {
      const normalized = normalizeTag(tag);
      if (!normalized) throw new CocApiError(400, "badRequest", `Invalid player tag: ${tag}`);
      const result = VerifyTokenResult.parse(
        await get(`/players/${encodeTag(normalized)}/verifytoken`, {
          method: "POST",
          body: { token: playerToken },
        }),
      );
      return result.status === "ok" && normalizeTag(result.tag) === normalized;
    },
    async searchClans(name, limit = 20) {
      const query = name.trim();
      if (query.length < 3) {
        throw new CocApiError(400, "badRequest", "A clan search needs at least three characters.");
      }
      const params = new URLSearchParams({ name: query, limit: String(limit) });
      return ClanSearch.parse(await get(`/clans?${params}`)).items;
    },
  } satisfies CocClient;
}
