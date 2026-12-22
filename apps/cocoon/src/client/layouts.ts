import {
  FACING_STEP,
  fromLegacyId,
  isHall,
  LAYOUT_SIZE,
  type Layout,
  layoutVillage,
  readGameLayoutLink,
} from "@cocoon/core";
import type { GameDataBundle, Village } from "@cocoon/game-data";
import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deviceStorage, followOtherTabs } from "./deviceStorage";

const Placement = z.object({
  id: z.number().int().nonnegative(),
  x: z
    .number()
    .int()
    .min(0)
    .max(LAYOUT_SIZE - 1),
  y: z
    .number()
    .int()
    .min(0)
    .max(LAYOUT_SIZE - 1),
  alt: z.literal(true).optional(),
  facing: z.number().int().min(0).max(359).multipleOf(FACING_STEP).optional(),
  stage: z.number().int().min(2).max(9).optional(),
});

export const SavedLayout = z.object({
  id: z.string().regex(/^[\w-]{1,40}$/),
  name: z.string().max(80),
  townHall: z.number().int().min(1).max(99),
  village: z.literal("builderBase").optional(),
  placements: Placement.array().max(5000),
  /** The saved village it was made for, if any. */
  villageId: z.string().min(1).max(20).optional(),
  /** The game's link to this base, from "Copy Layout Link" in the game. */
  gameLink: z
    .string()
    .max(400)
    .refine((link) => readGameLayoutLink(link)?.url === link)
    .optional(),
  /** Last change, in ms since the epoch. */
  updatedAt: z.number(),
});
export type SavedLayout = z.infer<typeof SavedLayout>;

interface LayoutState {
  layouts: Record<string, SavedLayout>;
  /** Saves a new layout and returns its id. */
  create(name: string, layout: Layout, villageId?: string): string;
  update(id: string, changes: Partial<Pick<SavedLayout, "name" | "townHall" | "placements">>): void;
  /** Keeps the game's link to the base, tidied; null forgets it. */
  setGameLink(id: string, link: string | null): void;
  /** Says which saved village it's for; null for none. */
  setVillage(id: string, villageId: string | null): void;
  remove(id: string): void;
}

const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/** Base layouts drawn in the layout editor, kept in this browser. */
export const useLayouts = create<LayoutState>()(
  persist(
    (set) => ({
      layouts: {},
      create(name, layout, villageId) {
        const id = newId();
        set((state) => ({
          layouts: {
            ...state.layouts,
            [id]: {
              id,
              name,
              ...layout,
              ...(villageId ? { villageId } : {}),
              updatedAt: Date.now(),
            },
          },
        }));
        return id;
      },
      update: (id, changes) =>
        set((state) => {
          const saved = state.layouts[id];
          if (!saved) return state;
          return {
            layouts: { ...state.layouts, [id]: { ...saved, ...changes, updatedAt: Date.now() } },
          };
        }),
      setGameLink: (id, link) =>
        set((state) => {
          const saved = state.layouts[id];
          if (!saved) return state;
          const { gameLink: _, ...rest } = saved;
          const url = link === null ? undefined : readGameLayoutLink(link)?.url;
          // A link that wouldn't be read back would take the whole layout with it.
          if (!SavedLayout.shape.gameLink.safeParse(url).success) return state;
          return {
            layouts: {
              ...state.layouts,
              [id]: { ...rest, ...(url ? { gameLink: url } : {}), updatedAt: Date.now() },
            },
          };
        }),
      setVillage: (id, villageId) =>
        set((state) => {
          const saved = state.layouts[id];
          if (!saved) return state;
          const { villageId: _, ...rest } = saved;
          return {
            layouts: {
              ...state.layouts,
              [id]: { ...rest, ...(villageId ? { villageId } : {}), updatedAt: Date.now() },
            },
          };
        }),
      remove: (id) =>
        set((state) => {
          const { [id]: _, ...layouts } = state.layouts;
          return { layouts };
        }),
    }),
    {
      name: "cocoon:layouts",
      version: 2,
      storage: deviceStorage,
      // Version 1 stored buildings and traps under old, row-based ids.
      migrate(persisted, version) {
        if (version >= 2) return persisted;
        const stored = (persisted ?? {}) as { layouts?: Record<string, unknown> };
        const layouts = Object.fromEntries(
          Object.entries(stored.layouts ?? {}).map(([id, value]) => {
            const parsed = SavedLayout.safeParse(value);
            if (!parsed.success) return [id, value];
            const placements = parsed.data.placements.map((p) => ({
              ...p,
              id: fromLegacyId(p.id),
            }));
            return [id, { ...parsed.data, placements }];
          }),
        );
        return { ...stored, layouts };
      },
      // Keep only layouts that still parse.
      merge(persisted, current) {
        const stored = (persisted ?? {}) as { layouts?: Record<string, unknown> };
        const layouts: Record<string, SavedLayout> = {};
        for (const value of Object.values(stored.layouts ?? {})) {
          const parsed = SavedLayout.safeParse(value);
          if (parsed.success) layouts[parsed.data.id] = parsed.data;
        }
        return { ...current, layouts };
      },
    },
  ),
);

followOtherTabs(useLayouts);

/** The layouts made for one of a saved village's two villages, last changed first. */
export const layoutsFor = (
  layouts: Record<string, SavedLayout>,
  villageId: string,
  village: Village,
) =>
  Object.values(layouts)
    .filter((l) => l.villageId === villageId && layoutVillage(l) === village)
    .toSorted((a, b) => b.updatedAt - a.updatedAt);

/** What a village's level is named for. */
export const hallName = (village: Village) =>
  village === "builderBase" ? "Builder Hall" : "Town Hall";

/** The highest level of a village's hall in the game data. */
export const maxHallLevel = (bundle: GameDataBundle, village: Village) =>
  bundle.items.find((item) => item.village === village && isHall(item))?.levels.length ?? 1;

/** A fresh seed for the layout generator, so each generated base differs. */
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
