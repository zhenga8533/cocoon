import type { Clan, ClanSummary, ClanWar, Player, WarLogEntry } from "@cocoon/coc-api";
import type { ApiError } from "../shared/api";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError["error"] | "network",
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { Accept: "application/json" } });
  } catch {
    throw new ApiRequestError(0, "network", "Couldn't reach Cocoon. Check your connection.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      res.status,
      body?.error ?? "upstream_error",
      body?.message ?? `Request failed (${res.status})`,
    );
  }
  return res.json() as Promise<T>;
}

export const fetchPlayer = (tag: string) =>
  getJson<Player>(`/api/players/${encodeURIComponent(tag)}`);

export const fetchClan = (tag: string) => getJson<Clan>(`/api/clans/${encodeURIComponent(tag)}`);

export const searchClans = (name: string) =>
  getJson<ClanSummary[]>(`/api/clans?${new URLSearchParams({ name })}`);

export const fetchClanWar = (tag: string) =>
  getJson<ClanWar>(`/api/clans/${encodeURIComponent(tag)}/war`);

export const fetchWarLog = (tag: string) =>
  getJson<WarLogEntry[]>(`/api/clans/${encodeURIComponent(tag)}/warlog`);
