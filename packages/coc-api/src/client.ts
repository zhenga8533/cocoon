import { encodeTag, normalizeTag } from "@cocoon/core";
import { Clan, ClanSearch, type ClanSummary, Player } from "./schemas";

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
}

export function createCocClient({ baseUrl, token, fetch = globalThis.fetch }: CocClientOptions) {
  const root = baseUrl.replace(/\/+$/, "");

  async function get(path: string): Promise<unknown> {
    const response = await fetch(`${root}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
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
    return response.json();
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
