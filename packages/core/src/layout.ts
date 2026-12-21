import type { GameDataBundle, StageLimits, Upgradable, Village } from "@cocoon/game-data";
import { fromLegacyId } from "./legacyIds";
import { maxLevelAt } from "./planner";
import { copiesAllowed, isHall } from "./villages";

/** Tiles along each side of a village's buildable area. */
export const LAYOUT_SIZE = 44;

/** One building, trap or wall on the map: its game-data id and its top-left tile. */
export interface Placement {
  id: number;
  x: number;
  y: number;
  /** A defense switched to its other mode (a Ground & Air X-Bow, a geared-up Cannon). */
  alt?: true;
  /**
   * A defense that fires one way (Air Sweeper, Firespitter): where it points, in degrees clockwise
   * from the top of the map, a multiple of 45. Left out, it points up.
   */
  facing?: number;
  /** Builder Base: the stage it stands in, from 2 up. Left out, it's in stage 1. */
  stage?: number;
}

/** Facings a layout can record: every 45 degrees. */
export const FACING_STEP = 45;

export interface Layout {
  /** The hall level the layout is for: the Town Hall's, or the Builder Hall's. */
  townHall: number;
  /** Left out for the home village. */
  village?: "builderBase";
  placements: Placement[];
}

export const layoutVillage = (layout: Layout): Village => layout.village ?? "home";
export const stageOf = (placement: Placement) => placement.stage ?? 1;

/** Something a Town Hall level can place: the item, its footprint in tiles and how many. */
export interface LayoutPiece {
  item: Upgradable;
  size: number;
  allowed: number;
}

/**
 * The buildings, traps and walls a village can have at a hall level, in game-data order, across
 * all its stages. The hall itself is always one; a building the game gives a stage without a count
 * (O.T.T.O's Outpost) is one from the hall level it's built at. Copies merged into merged buildings
 * aren't there to place: `mergedCopies` says how many of each merged building there are (none by
 * default; see `layoutMerges` and `mergedAtMax`).
 */
export function layoutPieces(
  bundle: GameDataBundle,
  townHall: number,
  village: Village = "home",
  mergedCopies: (into: Upgradable) => number = () => 0,
): LayoutPiece[] {
  const pieces: LayoutPiece[] = [];
  for (const item of bundle.items) {
    if (item.village !== village || (item.kind !== "building" && item.kind !== "trap")) continue;
    if (!item.size) continue;
    const allowed = isHall(item)
      ? 1
      : (copiesAllowed(bundle, item, townHall, mergedCopies) ??
        (item.stage && (item.levels[0]?.hallLevel ?? Infinity) <= townHall ? 1 : 0));
    if (allowed > 0) pieces.push({ item, size: item.size, allowed });
  }
  return pieces;
}

/** The limits a Builder Base stage has at a hall level; none below the level stages start. */
function stageLimitsAt(
  bundle: GameDataBundle,
  townHall: number,
  stage: number,
): StageLimits | undefined {
  const limits = bundle.builderBaseStages?.stages.find((s) => s.stage === stage)?.limits ?? [];
  return limits.filter((l) => l.hall <= townHall).at(-1);
}

/**
 * The stages a village is fought in at a hall level, each a base of its own: just 1 for the home
 * village, and for the Builder Base until its second stage opens.
 */
export function layoutStages(bundle: GameDataBundle, townHall: number, village: Village): number[] {
  if (village === "home") return [1];
  const stages = (bundle.builderBaseStages?.stages ?? [])
    .map((s) => s.stage)
    .filter((stage) => stageLimitsAt(bundle, townHall, stage))
    .sort((a, b) => a - b);
  return stages.length > 1 ? stages : [1];
}

/** A cap a stage puts on a group of pieces together: its defenses, or its traps. */
export interface StageCap {
  group: "defenses" | "traps";
  ids: ReadonlySet<number>;
  max: number;
}

export interface StageRules {
  /** What the stage can hold on its own: `allowed` is the most of each, whatever other stages hold. */
  pieces: LayoutPiece[];
  caps: StageCap[];
}

/** How many of each merged building a layout places, which takes the copies merged into them. */
export const layoutMerges = (layout: Layout) => {
  const counts = placedCounts(layout.placements);
  return (into: Upgradable) => counts.get(into.id) ?? 0;
};

/** What one stage of a village can hold at a hall level. */
export function stageRules(
  bundle: GameDataBundle,
  townHall: number,
  village: Village,
  stage: number,
): StageRules {
  const all = layoutPieces(bundle, townHall, village);
  const limits =
    layoutStages(bundle, townHall, village).length > 1
      ? stageLimitsAt(bundle, townHall, stage)
      : undefined;
  if (!limits) return { pieces: stage === 1 ? all : [], caps: [] };
  const counts = new Map(limits.buildings.map((b) => [b.id, b.count]));
  const pieces = all.flatMap((piece) => {
    if (piece.item.stage !== undefined && piece.item.stage !== stage) return [];
    const allowed = Math.min(piece.allowed, counts.get(piece.item.id) ?? piece.allowed);
    return allowed > 0 ? [{ ...piece, allowed }] : [];
  });
  const defenses = new Set(bundle.builderBaseStages?.defenses ?? []);
  const ids = (keep: (piece: LayoutPiece) => boolean) =>
    new Set(pieces.filter(keep).map((piece) => piece.item.id));
  return {
    pieces,
    caps: [
      { group: "defenses", ids: ids((p) => defenses.has(p.item.id)), max: limits.defenses },
      { group: "traps", ids: ids((p) => p.item.kind === "trap"), max: limits.traps },
    ],
  };
}

/**
 * What can still go in one stage of a layout: each piece's `allowed` is the most this stage can
 * hold given what the layout's other stages already hold.
 */
export function stagePieces(bundle: GameDataBundle, layout: Layout, stage: number): StageRules {
  const village = layoutVillage(layout);
  const totals = new Map(
    layoutPieces(bundle, layout.townHall, village, layoutMerges(layout)).map((p) => [
      p.item.id,
      p.allowed,
    ]),
  );
  const elsewhere = placedCounts(layout.placements.filter((p) => stageOf(p) !== stage));
  const rules = stageRules(bundle, layout.townHall, village, stage);
  return {
    pieces: rules.pieces.map((piece) => ({
      ...piece,
      allowed: Math.max(
        0,
        Math.min(
          piece.allowed,
          (totals.get(piece.item.id) ?? 0) - (elsewhere.get(piece.item.id) ?? 0),
        ),
      ),
    })),
    caps: rules.caps,
  };
}

/**
 * The level a piece is shown at in a village of `townHall`: the hall is that level, anything else
 * the highest level that hall allows.
 */
export function layoutLevel(item: Upgradable, townHall: number): number {
  if (isHall(item)) return Math.min(townHall, item.levels.length);
  return Math.max(1, maxLevelAt(item, townHall));
}

/** Each tile's placement, by index into `placements`, or -1 where the ground is free. */
export function occupancy(
  placements: readonly Placement[],
  sizeOf: (id: number) => number,
): Int16Array {
  const grid = new Int16Array(LAYOUT_SIZE * LAYOUT_SIZE).fill(-1);
  for (const [index, { id, x, y }] of placements.entries()) {
    const size = sizeOf(id);
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx < LAYOUT_SIZE && ty < LAYOUT_SIZE) grid[ty * LAYOUT_SIZE + tx] = index;
      }
    }
  }
  return grid;
}

/**
 * Whether a footprint of `size` fits with its top-left tile at (x, y): inside the map and on free
 * ground, apart from the placement at `ignore` (the one being moved).
 */
export function fits(grid: Int16Array, size: number, x: number, y: number, ignore = -1): boolean {
  if (x < 0 || y < 0 || x + size > LAYOUT_SIZE || y + size > LAYOUT_SIZE) return false;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const at = grid[(y + dy) * LAYOUT_SIZE + x + dx] ?? -1;
      if (at !== -1 && at !== ignore) return false;
    }
  }
  return true;
}

/** How many of each id are placed. */
export function placedCounts(placements: readonly Placement[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const { id } of placements) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/**
 * Keeps what can stand on the map: known pieces in a stage the village has, inside the map, not
 * overlapping what came before in their stage, and no more of each than the hall and the stage
 * allow. For layouts read from a link or older game data.
 */
export function tidyLayout(bundle: GameDataBundle, layout: Layout): Layout {
  const village = layoutVillage(layout);
  const totals = new Map(
    layoutPieces(bundle, layout.townHall, village, layoutMerges(layout)).map((p) => [
      p.item.id,
      p.allowed,
    ]),
  );
  const stages = new Map(
    layoutStages(bundle, layout.townHall, village).map((stage) => {
      const rules = stageRules(bundle, layout.townHall, village, stage);
      return [
        stage,
        {
          byId: new Map(rules.pieces.map((piece) => [piece.item.id, piece])),
          caps: rules.caps.map((cap) => ({ ...cap, used: 0 })),
          counts: new Map<number, number>(),
          grid: new Int16Array(LAYOUT_SIZE * LAYOUT_SIZE).fill(-1),
        },
      ];
    }),
  );
  const kept: Placement[] = [];
  const counts = new Map<number, number>();
  for (const placement of layout.placements) {
    const stage = stages.get(stageOf(placement));
    const piece = stage?.byId.get(placement.id);
    if (!stage || !piece) continue;
    const count = counts.get(placement.id) ?? 0;
    const inStage = stage.counts.get(placement.id) ?? 0;
    if (count >= (totals.get(placement.id) ?? 0) || inStage >= piece.allowed) continue;
    const caps = stage.caps.filter((cap) => cap.ids.has(placement.id));
    if (caps.some((cap) => cap.used >= cap.max)) continue;
    if (!fits(stage.grid, piece.size, placement.x, placement.y)) continue;
    for (let dy = 0; dy < piece.size; dy++) {
      for (let dx = 0; dx < piece.size; dx++) {
        stage.grid[(placement.y + dy) * LAYOUT_SIZE + placement.x + dx] = kept.length;
      }
    }
    counts.set(placement.id, count + 1);
    stage.counts.set(placement.id, inStage + 1);
    for (const cap of caps) cap.used++;
    const step = piece.item.attack?.aimStepDegrees;
    const facing = placement.facing;
    kept.push({
      id: placement.id,
      x: placement.x,
      y: placement.y,
      ...(placement.alt ? { alt: true as const } : {}),
      ...(step && facing && facing > 0 && facing < 360 && facing % step === 0 ? { facing } : {}),
      ...(stageOf(placement) > 1 ? { stage: stageOf(placement) } : {}),
    });
  }
  return {
    townHall: layout.townHall,
    ...(village === "builderBase" ? { village } : {}),
    placements: kept,
  };
}

/** Home village layouts in one stage. */
const CODE_VERSION = 3;
/** Any layout: the village, and the pieces stage by stage. */
const STAGED_CODE_VERSION = 4;
/** Versions 1 and 2 are laid out as 3 and 4, with old, row-based ids (see `fromLegacyId`). */
const LEGACY_VERSIONS: Readonly<Record<number, number>> = {
  1: CODE_VERSION,
  2: STAGED_CODE_VERSION,
};
const ALT_BIT = 0x80;
const COORD_BITS = 0x3f;

/**
 * A layout as a short, URL-safe code. Numbers are LEB128 varints; tiles are one byte per coordinate.
 *
 * Version 3, for home villages: the Town Hall, then for each kind of piece its id, how many and
 * their tiles. Version 4 puts the village (0 home, 1 Builder Base) before the hall, and after it how
 * many stages follow, each its number, how many kinds of piece, then the kinds as in version 3.
 * Versions 1 and 2 are the same as 3 and 4, from before ids followed the game files' `GlobalID`.
 *
 * The map needs only six bits of each coordinate, so the rest hold a defense's settings: the x
 * byte's top bit says it's in its other mode, and its next bit with the y byte's top two bits are
 * its facing in 45 degree steps.
 */
export function encodeLayout(layout: Layout): string {
  const village = layoutVillage(layout);
  const staged = village !== "home" || layout.placements.some((p) => stageOf(p) !== 1);
  const bytes: number[] = [staged ? STAGED_CODE_VERSION : CODE_VERSION];
  const varint = (value: number) => {
    let rest = value;
    while (rest >= 0x80) {
      bytes.push((rest & 0x7f) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    bytes.push(rest);
  };
  const pieces = (placements: readonly Placement[]) => {
    const byId = new Map<number, Placement[]>();
    for (const placement of placements) {
      byId.set(placement.id, [...(byId.get(placement.id) ?? []), placement]);
    }
    return byId;
  };
  const write = (byId: Map<number, Placement[]>) => {
    for (const [id, placements] of byId) {
      varint(id);
      varint(placements.length);
      for (const { x, y, alt, facing } of placements) {
        const turn = Math.round((facing ?? 0) / FACING_STEP) & 0b111;
        bytes.push((alt ? ALT_BIT : 0) | ((turn & 1) << 6) | x, ((turn >> 1) << 6) | y);
      }
    }
  };
  if (!staged) {
    varint(layout.townHall);
    write(pieces(layout.placements));
    return toBase64Url(bytes);
  }
  varint(village === "builderBase" ? 1 : 0);
  varint(layout.townHall);
  const stages = [...new Set(layout.placements.map(stageOf))].sort((a, b) => a - b);
  varint(stages.length);
  for (const stage of stages) {
    const byId = pieces(layout.placements.filter((p) => stageOf(p) === stage));
    varint(stage);
    varint(byId.size);
    write(byId);
  }
  return toBase64Url(bytes);
}

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function toBase64Url(bytes: readonly number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let c = 0; c < chars; c++) out += BASE64URL[(chunk >> (18 - c * 6)) & 63];
  }
  return out;
}

/** Null when the text isn't base64url or has a stray trailing character. */
function fromBase64Url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = BASE64URL.indexOf(char);
    if (value < 0) return null;
    buffer = ((buffer << 6) | value) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

/** Reads a layout code back; null when it isn't one. Pass the result through `tidyLayout`. */
export function decodeLayout(code: string): Layout | null {
  if (!/^[\w-]{1,8000}$/.test(code)) return null;
  const bytes = fromBase64Url(code);
  if (!bytes) return null;
  let at = 0;
  const varint = (): number | null => {
    let value = 0;
    let scale = 1;
    for (let i = 0; i < 5; i++) {
      const byte = bytes[at++];
      if (byte === undefined) return null;
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
      scale *= 0x80;
    }
    return null;
  };
  /** Reads `kinds` kinds of piece (or all that are left), each placed in `stage`. */
  const read = (placements: Placement[], stage: number, kinds = Infinity) => {
    for (let kind = 0; kind < kinds && (kinds !== Infinity || at < bytes.length); kind++) {
      const stated = varint();
      const count = varint();
      if (stated === null || count === null || at + count * 2 > bytes.length) return false;
      const id = legacy ? fromLegacyId(stated) : stated;
      for (let i = 0; i < count; i++) {
        const first = bytes[at++] as number;
        const second = bytes[at++] as number;
        const x = first & COORD_BITS;
        const y = second & COORD_BITS;
        if (x >= LAYOUT_SIZE || y >= LAYOUT_SIZE) return false;
        const turn = ((first >> 6) & 1) | ((second >> 6) << 1);
        placements.push({
          id,
          x,
          y,
          ...(first & ALT_BIT ? { alt: true as const } : {}),
          ...(turn ? { facing: turn * FACING_STEP } : {}),
          ...(stage > 1 ? { stage } : {}),
        });
      }
    }
    return true;
  };
  const stated = bytes[at++] ?? 0;
  const legacy = stated in LEGACY_VERSIONS;
  const version = LEGACY_VERSIONS[stated] ?? stated;
  const placements: Placement[] = [];
  if (version === CODE_VERSION) {
    const townHall = varint();
    if (!townHall || townHall > 99 || !read(placements, 1)) return null;
    return { townHall, placements };
  }
  if (version !== STAGED_CODE_VERSION) return null;
  const village = varint();
  const townHall = varint();
  const stages = varint();
  if ((village !== 0 && village !== 1) || !townHall || townHall > 99 || stages === null) {
    return null;
  }
  for (let i = 0; i < stages; i++) {
    const stage = varint();
    const kinds = varint();
    if (!stage || stage > 9 || kinds === null || !read(placements, stage, kinds)) return null;
  }
  if (at !== bytes.length) return null;
  return { townHall, ...(village === 1 ? { village: "builderBase" as const } : {}), placements };
}
