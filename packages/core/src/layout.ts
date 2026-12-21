import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";

/** Tiles along each side of the home village's buildable area. */
export const LAYOUT_SIZE = 44;

const TOWN_HALL = "town-hall";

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
}

/** Facings a layout can record: every 45 degrees. */
export const FACING_STEP = 45;

export interface Layout {
  townHall: number;
  placements: Placement[];
}

/** Something a Town Hall level can place: the item, its footprint in tiles and how many. */
export interface LayoutPiece {
  item: Upgradable;
  size: number;
  allowed: number;
}

/**
 * The home village's buildings, traps and walls a Town Hall level can have, in game-data order.
 * The Town Hall itself is always one.
 */
export function layoutPieces(bundle: GameDataBundle, townHall: number): LayoutPiece[] {
  const pieces: LayoutPiece[] = [];
  for (const item of bundle.items) {
    if (item.village !== "home" || (item.kind !== "building" && item.kind !== "trap")) continue;
    if (!item.size) continue;
    const allowed = item.key === TOWN_HALL ? 1 : (item.countByHall?.[townHall - 1] ?? 0);
    if (allowed > 0) pieces.push({ item, size: item.size, allowed });
  }
  return pieces;
}

/**
 * The level a piece is shown at in a village of `townHall`: the Town Hall is that level, anything
 * else the highest level that Town Hall allows.
 */
export function layoutLevel(item: Upgradable, townHall: number): number {
  if (item.key === TOWN_HALL) return Math.min(townHall, item.levels.length);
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
 * Keeps what can stand on the map: known pieces, inside it, not overlapping what came before, and
 * no more of each than the Town Hall allows. For layouts read from a link or older game data.
 */
export function tidyLayout(layout: Layout, pieces: readonly LayoutPiece[]): Layout {
  const byId = new Map(pieces.map((piece) => [piece.item.id, piece]));
  const kept: Placement[] = [];
  const counts = new Map<number, number>();
  const grid = new Int16Array(LAYOUT_SIZE * LAYOUT_SIZE).fill(-1);
  for (const placement of layout.placements) {
    const piece = byId.get(placement.id);
    if (!piece) continue;
    const count = counts.get(placement.id) ?? 0;
    if (count >= piece.allowed) continue;
    if (!fits(grid, piece.size, placement.x, placement.y)) continue;
    for (let dy = 0; dy < piece.size; dy++) {
      for (let dx = 0; dx < piece.size; dx++) {
        grid[(placement.y + dy) * LAYOUT_SIZE + placement.x + dx] = kept.length;
      }
    }
    counts.set(placement.id, count + 1);
    const step = piece.item.attack?.aimStepDegrees;
    const facing = placement.facing;
    kept.push({
      id: placement.id,
      x: placement.x,
      y: placement.y,
      ...(placement.alt ? { alt: true as const } : {}),
      ...(step && facing && facing > 0 && facing < 360 && facing % step === 0 ? { facing } : {}),
    });
  }
  return { townHall: layout.townHall, placements: kept };
}

const CODE_VERSION = 1;
const ALT_BIT = 0x80;
const COORD_BITS = 0x3f;

/**
 * A layout as a short, URL-safe code: a version, the Town Hall, then for each kind of piece its id,
 * how many and their tiles. Numbers are LEB128 varints; tiles are one byte per coordinate. The map
 * needs only six bits of each, so the rest hold a defense's settings: the x byte's top bit says it's
 * in its other mode, and its next bit with the y byte's top two bits are its facing in 45 degree
 * steps.
 */
export function encodeLayout(layout: Layout): string {
  const bytes: number[] = [CODE_VERSION];
  const varint = (value: number) => {
    let rest = value;
    while (rest >= 0x80) {
      bytes.push((rest & 0x7f) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    bytes.push(rest);
  };
  varint(layout.townHall);
  const byId = new Map<number, Placement[]>();
  for (const placement of layout.placements) {
    byId.set(placement.id, [...(byId.get(placement.id) ?? []), placement]);
  }
  for (const [id, placements] of byId) {
    varint(id);
    varint(placements.length);
    for (const { x, y, alt, facing } of placements) {
      const turn = Math.round((facing ?? 0) / FACING_STEP) & 0b111;
      bytes.push((alt ? ALT_BIT : 0) | ((turn & 1) << 6) | x, ((turn >> 1) << 6) | y);
    }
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
  if (bytes[at++] !== CODE_VERSION) return null;
  const townHall = varint();
  if (!townHall || townHall > 99) return null;
  const placements: Placement[] = [];
  while (at < bytes.length) {
    const id = varint();
    const count = varint();
    if (id === null || count === null || at + count * 2 > bytes.length) return null;
    for (let i = 0; i < count; i++) {
      const first = bytes[at++] as number;
      const second = bytes[at++] as number;
      const x = first & COORD_BITS;
      const y = second & COORD_BITS;
      if (x >= LAYOUT_SIZE || y >= LAYOUT_SIZE) return null;
      const turn = ((first >> 6) & 1) | ((second >> 6) << 1);
      placements.push({
        id,
        x,
        y,
        ...(first & ALT_BIT ? { alt: true as const } : {}),
        ...(turn ? { facing: turn * FACING_STEP } : {}),
      });
    }
  }
  return { townHall, placements };
}
