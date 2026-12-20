import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface RecentPlayer {
  tag: string;
  name: string;
  townHallLevel: number;
}

/** How many lookups to remember. */
const LIMIT = 6;

interface RecentPlayersState {
  players: RecentPlayer[];
  remember(player: RecentPlayer): void;
  clear(): void;
}

function isRecentPlayer(value: unknown): value is RecentPlayer {
  const p = value as Partial<RecentPlayer> | null;
  return (
    typeof p?.tag === "string" && typeof p.name === "string" && typeof p.townHallLevel === "number"
  );
}

/** The players looked up most recently in this browser, newest first. */
export const useRecentPlayers = create<RecentPlayersState>()(
  persist(
    (set) => ({
      players: [],
      remember: (player) =>
        set((state) => ({
          players: [player, ...state.players.filter((p) => p.tag !== player.tag)].slice(0, LIMIT),
        })),
      clear: () => set({ players: [] }),
    }),
    {
      name: "cocoon:recent-players",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ players: state.players }),
      merge: (persisted, current) => {
        const players = (persisted as { players?: unknown } | undefined)?.players;
        return {
          ...current,
          players: Array.isArray(players) ? players.filter(isRecentPlayer).slice(0, LIMIT) : [],
        };
      },
    },
  ),
);
