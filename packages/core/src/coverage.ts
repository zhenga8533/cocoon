import type { AttackMode, Upgradable } from "@cocoon/game-data";
import { LAYOUT_SIZE, type Layout, layoutLevel, type Placement } from "./layout";
import { isWall } from "./villages";

/** Why coverage leaves a defense out. */
export type SkipReason =
  /** It fires in an arc, and the game data doesn't say how it turns. */
  | "facesOneWay"
  /** It doesn't target troops itself (Spell Tower). */
  | "noTargets";

/** How a piece defends at a Town Hall level. */
export interface Defense {
  normal: AttackMode;
  /** The mode a player can switch it to; `gearUp` when it takes a geared-up building. */
  alternate?: AttackMode & { gearUp?: boolean };
  /**
   * Defenses that fire one way (Air Sweeper, Firespitter): the arc's width, and the step a player
   * turns it by. A placement's `facing` says where it points.
   */
  arc?: { degrees: number; stepDegrees: number };
  skipped?: SkipReason;
}

/** The arc a defense fires in: its width, and where its middle points. */
export interface Arc {
  degrees: number;
  /** Degrees clockwise from the top of the map. */
  facing: number;
}

/**
 * How a building defends in a village of `townHall`, at the highest level that Town Hall allows;
 * null when it doesn't (most buildings, a Builder's Hut before it's armed, a Town Hall without a
 * weapon).
 */
export function defenseOf(item: Upgradable, townHall: number): Defense | null {
  const level = item.levels[layoutLevel(item, townHall) - 1];
  if (level?.attack) return { normal: level.attack };
  if (!item.attack || level?.dps === 0) return null;
  const { alternate, coneDegrees, aimStepDegrees, ...normal } = item.attack;
  const targets = (mode: AttackMode) => mode.air || mode.ground;
  const skipped: SkipReason | undefined =
    coneDegrees !== undefined && aimStepDegrees === undefined
      ? "facesOneWay"
      : !targets(normal) && !(alternate && targets(alternate))
        ? "noTargets"
        : undefined;
  return {
    normal,
    ...(alternate ? { alternate } : {}),
    ...(coneDegrees !== undefined && aimStepDegrees !== undefined
      ? { arc: { degrees: coneDegrees, stepDegrees: aimStepDegrees } }
      : {}),
    ...(skipped ? { skipped } : {}),
  };
}

/** The mode a placed defense is in. */
export function modeOf(defense: Defense, placement: Placement): AttackMode {
  return placement.alt && defense.alternate ? defense.alternate : defense.normal;
}

/**
 * Where a placed one-way defense points, in degrees clockwise from the top of the map: its
 * `facing` turned to the nearest step it can take, or the top when it has none.
 */
export function facingOf(defense: Defense, placement: Placement): number {
  if (!defense.arc) return 0;
  const step = defense.arc.stepDegrees;
  return (((Math.round((placement.facing ?? 0) / step) * step) % 360) + 360) % 360;
}

/** The arc a placed defense fires in, if it fires one way. */
export function arcOf(defense: Defense, placement: Placement): Arc | undefined {
  return defense.arc
    ? { degrees: defense.arc.degrees, facing: facingOf(defense, placement) }
    : undefined;
}

/**
 * Whether a defense of `size` with its top-left tile at (x, y) reaches the point (px, py): within
 * its range and, for one that fires one way, inside its arc.
 */
export function reaches(
  mode: AttackMode,
  x: number,
  y: number,
  size: number,
  px: number,
  py: number,
  arc?: Arc,
): boolean {
  const dx = px - (x + size / 2);
  const dy = py - (y + size / 2);
  const distance = Math.hypot(dx, dy);
  if (distance > mode.range || distance < (mode.minRange ?? 0)) return false;
  if (!arc || distance === 0) return true;
  // Bearing clockwise from the top of the map, against the arc's middle.
  const bearing = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const off = Math.abs(((((bearing - arc.facing) % 360) + 540) % 360) - 180);
  return off <= arc.degrees / 2;
}

/** How many defenses reach a spot, against ground troops and against air. */
export interface Reach {
  ground: number;
  air: number;
}

export interface Coverage {
  /** Defenses reaching each tile's centre, row by row; index `y * LAYOUT_SIZE + x`. */
  ground: Uint8Array;
  air: Uint8Array;
  /**
   * For each placement, by index: the defenses reaching the ground around it, where troops stand
   * to attack it (its tiles and a tile on every side). Null for walls and traps.
   */
  reach: (Reach | null)[];
  /** Placed defenses that coverage leaves out, by placement index. */
  skipped: { index: number; reason: SkipReason }[];
}

/**
 * Where a layout's defenses reach, measured from each defense's centre to each tile's centre, with
 * every defense at the highest level its Town Hall allows.
 */
export function layoutCoverage(layout: Layout, items: ReadonlyMap<number, Upgradable>): Coverage {
  const ground = new Uint8Array(LAYOUT_SIZE * LAYOUT_SIZE);
  const air = new Uint8Array(LAYOUT_SIZE * LAYOUT_SIZE);
  const skipped: Coverage["skipped"] = [];
  const sources: { mode: AttackMode; x: number; y: number; size: number; arc?: Arc }[] = [];
  const defenses = new Map<number, Defense | null>();

  for (const [index, placement] of layout.placements.entries()) {
    const item = items.get(placement.id);
    if (!item) continue;
    if (!defenses.has(item.id)) defenses.set(item.id, defenseOf(item, layout.townHall));
    const defense = defenses.get(item.id);
    if (!defense) continue;
    if (defense.skipped) {
      skipped.push({ index, reason: defense.skipped });
      continue;
    }
    const mode = modeOf(defense, placement);
    const size = item.size ?? 1;
    const arc = arcOf(defense, placement);
    sources.push({ mode, x: placement.x, y: placement.y, size, ...(arc ? { arc } : {}) });
    // Only tiles inside the range's bounding box can be reached.
    const cx = placement.x + size / 2;
    const cy = placement.y + size / 2;
    const from = (c: number) => Math.max(0, Math.floor(c - mode.range));
    const to = (c: number) => Math.min(LAYOUT_SIZE - 1, Math.ceil(c + mode.range));
    for (let ty = from(cy); ty <= to(cy); ty++) {
      for (let tx = from(cx); tx <= to(cx); tx++) {
        if (!reaches(mode, placement.x, placement.y, size, tx + 0.5, ty + 0.5, arc)) continue;
        const at = ty * LAYOUT_SIZE + tx;
        if (mode.ground) ground[at] = Math.min(255, (ground[at] ?? 0) + 1);
        if (mode.air) air[at] = Math.min(255, (air[at] ?? 0) + 1);
      }
    }
  }

  const reach = layout.placements.map((placement): Reach | null => {
    const item = items.get(placement.id);
    if (item?.kind !== "building" || isWall(item)) return null;
    const size = item.size ?? 1;
    const tilesAround: [number, number][] = [];
    for (let ty = placement.y - 1; ty <= placement.y + size; ty++) {
      for (let tx = placement.x - 1; tx <= placement.x + size; tx++) {
        if (tx >= 0 && ty >= 0 && tx < LAYOUT_SIZE && ty < LAYOUT_SIZE) tilesAround.push([tx, ty]);
      }
    }
    const result: Reach = { ground: 0, air: 0 };
    for (const source of sources) {
      const reached = tilesAround.some(([tx, ty]) =>
        reaches(source.mode, source.x, source.y, source.size, tx + 0.5, ty + 0.5, source.arc),
      );
      if (!reached) continue;
      if (source.mode.ground) result.ground++;
      if (source.mode.air) result.air++;
    }
    return result;
  });

  return { ground, air, reach, skipped };
}
