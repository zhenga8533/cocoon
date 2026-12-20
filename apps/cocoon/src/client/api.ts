import type { Clan, ClanSummary, ClanWar, Player, RaidSeason, WarLogEntry } from "@cocoon/coc-api";
import type { AccountResponse } from "../shared/account";
import type { ClanActivityResponse } from "../shared/activity";
import type { ApiError } from "../shared/api";
import type { ClanHistoryResponse, RecordedLeague } from "../shared/history";
import type { LeagueSeason } from "../shared/league";
import type { VillageSync } from "../shared/villages";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError["error"] | "network",
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(
  path: string,
  init: { method?: "POST"; body?: unknown } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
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

export const fetchLeague = (tag: string) =>
  getJson<LeagueSeason>(`/api/clans/${encodeURIComponent(tag)}/cwl`);

export const fetchRaids = (tag: string) =>
  getJson<RaidSeason[]>(`/api/clans/${encodeURIComponent(tag)}/raids`);

export const fetchHistory = (tag: string) =>
  getJson<ClanHistoryResponse>(`/api/clans/${encodeURIComponent(tag)}/history`);

export const trackClan = (tag: string) =>
  getJson<ClanHistoryResponse>(`/api/clans/${encodeURIComponent(tag)}/track`, { method: "POST" });

export const syncVillages = (body: VillageSync) =>
  getJson<VillageSync>("/api/villages/sync", { method: "POST", body });

export const fetchAccount = () => getJson<AccountResponse>("/api/auth/me");

export const signIn = (tag: string, token: string) =>
  getJson<AccountResponse>("/api/auth/sign-in", { method: "POST", body: { tag, token } });

export const signOut = () => getJson<AccountResponse>("/api/auth/sign-out", { method: "POST" });

export const fetchRecordedLeague = (tag: string, season: string) =>
  getJson<RecordedLeague>(
    `/api/clans/${encodeURIComponent(tag)}/history/league/${encodeURIComponent(season)}`,
  );

export const fetchActivity = (tag: string) =>
  getJson<ClanActivityResponse>(`/api/clans/${encodeURIComponent(tag)}/activity`);
