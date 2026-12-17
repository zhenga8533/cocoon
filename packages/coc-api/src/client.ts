import { encodeTag, normalizeTag } from "@cocoon/core";
import { Player } from "./schemas";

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
  } satisfies CocClient;
}
