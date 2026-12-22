import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deviceStorage, followOtherTabs } from "./deviceStorage";

export type Theme = "system" | "light" | "dark";
export const THEMES: readonly Theme[] = ["system", "light", "dark"];

interface ThemeState {
  theme: Theme;
  setTheme(theme: Theme): void;
}

/** The player's colour theme choice, kept in this browser. */
export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "system",
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: "cocoon:theme",
      version: 1,
      storage: deviceStorage,
      merge: (persisted, current) => {
        const theme = (persisted as Partial<ThemeState> | undefined)?.theme;
        return { ...current, theme: theme && THEMES.includes(theme) ? theme : "system" };
      },
    },
  ),
);

followOtherTabs(useTheme);

/** Puts the chosen theme on <html>; "system" leaves it to the browser's colour scheme. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

export function useApplyTheme() {
  const theme = useTheme((state) => state.theme);
  useEffect(() => applyTheme(theme), [theme]);
}
