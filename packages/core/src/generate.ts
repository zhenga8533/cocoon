import type { GameDataBundle, Upgradable, Village } from "@cocoon/game-data";
import { defenseOf } from "./coverage";
import {
  FACING_STEP,
  fits,
  LAYOUT_SIZE,
  type Layout,
  type LayoutPiece,
  layoutLevel,
  layoutPieces,
  layoutStages,
  occupancy,
  type Placement,
  type StageRules,
  stageRules,
} from "./layout";
import { isHall, isWall, mergedAtMax } from "./villages";

/** What a building is for, as far as laying out a base goes. Read from the game data. */
export type LayoutRole =
  "townHall" | "clanCastle" | "storage" | "defense" | "wall" | "trap" | "support";

const LOOT = ["gold", "elixir", "darkElixir", "builderGold", "builderElixir"] as const;

/**
 * A piece's role in a village of `townHall`: the hall goes in the middle, and so does a stage's own
 * hall (O.T.T.O's Outpost, which belongs to a stage and has no count); defenses attack; storages
 * hold loot; the Clan Castle is the building that houses both troops and spells, whose troops come
 * out to defend. Everything else supports the village and can stand outside the walls.
 */
export function layoutRole(item: Upgradable, townHall: number): LayoutRole {
  if (item.kind === "trap") return "trap";
  if (isWall(item)) return "wall";
  if (isHall(item) || (item.stage !== undefined && !item.countByHall)) return "townHall";
  const defense = defenseOf(item, townHall);
  if (defense && !defense.skipped) return "defense";
  const level = item.levels[layoutLevel(item, townHall) - 1];
  if (LOOT.some((resource) => level?.storage?.[resource])) return "storage";
  if (level?.capacity?.troops && level.capacity.spells) return "clanCastle";
  return "support";
}

export interface GenerateOptions {
  /** Picks among equally good choices; the same seed gives the same base. */
  seed?: number;
  /** How many swaps to try while evening out the defenses' coverage. */
  rounds?: number;
  /** Which village; the home village when left out. */
  village?: Village;
}

/** Side of a compartment's buildable square, and the step from one compartment to the next. */
const ROOM = 6;
const PITCH = ROOM + 1;
const MAX_ROOMS = 5;

/** A small seeded random number generator (mulberry32), so a seed always gives the same base. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Piece {
  piece: LayoutPiece;
  role: LayoutRole;
}

interface Room {
  /** Top-left tile of its buildable square. */
  x: number;
  y: number;
  /** Rings out from the middle room. */
  ring: number;
  grid: Uint8Array;
  defenses: number;
  storages: number;
}

/**
 * A starting base for a hall level, built from the game data: the hall in the middle of a grid of
 * walled compartments, the Clan Castle and storages around it, defenses spread evenly through the
 * compartments, support buildings outside the walls and traps spaced apart. Defenses are then
 * swapped about to even out what they cover. Everything the hall allows is placed where it fits;
 * walls go round the outside first, then the core, then the dividers between. A Builder Base with
 * stages gets a base in each, its pieces shared out between them.
 */
export function generateLayout(
  bundle: GameDataBundle,
  townHall: number,
  options: GenerateOptions = {},
): Layout {
  const village = options.village ?? "home";
  const rand = random(options.seed ?? 1);
  const placements: Placement[] = [];
  for (const [stage, pieces] of shareOut(bundle, townHall, village)) {
    for (const placement of generateStage(bundle, townHall, pieces, rand, options.rounds ?? 500)) {
      placements.push(stage > 1 ? { ...placement, stage } : placement);
    }
  }
  return {
    townHall,
    ...(village === "builderBase" ? { village } : {}),
    placements,
  };
}

/**
 * Shares a village's pieces out between its stages. Pieces with a stage of their own, or limits per
 * stage, fill the first stage first. Defenses and traps, which stages cap together, go one at a
 * time to the stage with the most of its cap free, so each stage gets a mix.
 */
function shareOut(
  bundle: GameDataBundle,
  townHall: number,
  village: Village,
): Map<number, LayoutPiece[]> {
  const stages = layoutStages(bundle, townHall, village);
  // A generated base is a finished one: it has merged what its hall allows.
  const all = layoutPieces(bundle, townHall, village, mergedAtMax(townHall));
  if (stages.length === 1) return new Map([[stages[0] ?? 1, all]]);
  const rules = new Map<number, StageRules>(
    stages.map((stage) => [stage, stageRules(bundle, townHall, village, stage)]),
  );
  const given = new Map(stages.map((stage) => [stage, new Map<number, number>()]));
  const used = new Map(stages.map((stage) => [stage, new Map<string, number>()]));
  const capsOf = (stage: number, id: number) =>
    rules.get(stage)?.caps.filter((cap) => cap.ids.has(id)) ?? [];
  /** How many more of `id` the stage can take. */
  const room = (stage: number, id: number) => {
    const piece = rules.get(stage)?.pieces.find((p) => p.item.id === id);
    if (!piece) return 0;
    const left = piece.allowed - (given.get(stage)?.get(id) ?? 0);
    const capLeft = capsOf(stage, id).map(
      (cap) => cap.max - (used.get(stage)?.get(cap.group) ?? 0),
    );
    return Math.max(0, Math.min(left, ...capLeft));
  };
  const give = (stage: number, id: number, count: number) => {
    const counts = given.get(stage);
    counts?.set(id, (counts.get(id) ?? 0) + count);
    const caps = used.get(stage);
    for (const cap of capsOf(stage, id)) caps?.set(cap.group, (caps.get(cap.group) ?? 0) + count);
  };
  const capped = (id: number) => stages.some((stage) => capsOf(stage, id).length > 0);

  for (const piece of all.filter((p) => !capped(p.item.id))) {
    let left = piece.allowed;
    for (const stage of stages) {
      const count = Math.min(left, room(stage, piece.item.id));
      give(stage, piece.item.id, count);
      left -= count;
    }
  }
  const grouped = all.filter((p) => capped(p.item.id)).sort((a, b) => b.size - a.size);
  const most = Math.max(0, ...grouped.map((p) => p.allowed));
  for (let round = 0; round < most; round++) {
    for (const piece of grouped) {
      if (round >= piece.allowed) continue;
      const id = piece.item.id;
      const free = (stage: number) =>
        Math.min(
          ...capsOf(stage, id).map(
            (cap) => (cap.max - (used.get(stage)?.get(cap.group) ?? 0)) / Math.max(1, cap.max),
          ),
        );
      const stage = stages
        .filter((s) => room(s, id) > 0)
        .sort(
          (a, b) =>
            free(b) - free(a) || (given.get(a)?.get(id) ?? 0) - (given.get(b)?.get(id) ?? 0),
        )[0];
      if (stage !== undefined) give(stage, id, 1);
    }
  }

  return new Map(
    stages.map((stage) => [
      stage,
      all.flatMap((piece) => {
        const allowed = given.get(stage)?.get(piece.item.id) ?? 0;
        return allowed > 0 ? [{ ...piece, allowed }] : [];
      }),
    ]),
  );
}

/** One stage's base, from the pieces it holds. */
function generateStage(
  bundle: GameDataBundle,
  townHall: number,
  pieces: readonly LayoutPiece[],
  rand: () => number,
  rounds: number,
): Placement[] {
  const all: Piece[] = pieces.flatMap((piece) => {
    const role = layoutRole(piece.item, townHall);
    return Array.from({ length: piece.allowed }, () => ({ piece, role }));
  });
  const of = (...roles: LayoutRole[]) => all.filter((p) => roles.includes(p.role));
  const bySize = (a: Piece, b: Piece) => b.piece.size - a.piece.size;

  // Enough compartments for the Town Hall, Clan Castle, storages and defenses, with room to spare
  // for the corners packing leaves.
  const core = of("townHall", "clanCastle", "storage", "defense");
  const area = core.reduce((sum, p) => sum + p.piece.size ** 2, 0);
  let side = 1;
  while (side < MAX_ROOMS && side * side * ROOM * ROOM < area * 1.2) side += 2;
  const span = side * PITCH + 1;
  const origin = Math.floor((LAYOUT_SIZE - span) / 2);
  const middle = (side - 1) / 2;

  const rooms: Room[] = [];
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      rooms.push({
        x: origin + 1 + i * PITCH,
        y: origin + 1 + j * PITCH,
        ring: Math.max(Math.abs(i - middle), Math.abs(j - middle)),
        grid: new Uint8Array(ROOM * ROOM),
        defenses: 0,
        storages: 0,
      });
    }
  }

  const placements: Placement[] = [];
  const roleOf: LayoutRole[] = [];
  /** Where a square of `size` first fits in a room, scanning row by row. */
  const spotIn = (room: Room, size: number) => {
    for (let y = 0; y + size <= ROOM; y++) {
      for (let x = 0; x + size <= ROOM; x++) {
        let free = true;
        for (let dy = 0; dy < size && free; dy++) {
          for (let dx = 0; dx < size && free; dx++) free = !room.grid[(y + dy) * ROOM + x + dx];
        }
        if (free) return { x, y };
      }
    }
    return null;
  };
  const putIn = (room: Room, p: Piece) => {
    const spot = spotIn(room, p.piece.size);
    if (!spot) return false;
    for (let dy = 0; dy < p.piece.size; dy++) {
      for (let dx = 0; dx < p.piece.size; dx++) room.grid[(spot.y + dy) * ROOM + spot.x + dx] = 1;
    }
    placements.push({ id: p.piece.item.id, x: room.x + spot.x, y: room.y + spot.y });
    roleOf.push(p.role);
    if (p.role === "defense") room.defenses++;
    if (p.role === "storage") room.storages++;
    return true;
  };
  /** Puts a piece in the first room, in `order`, with space for it; false when none has. */
  const putInFirst = (p: Piece, order: (a: Room, b: Room) => number) =>
    [...rooms].sort(order).some((room) => putIn(room, p));
  const outside: Piece[] = [];

  const hall = of("townHall")[0];
  const centre = rooms.find((room) => room.ring === 0);
  if (hall && centre && !putIn(centre, hall)) outside.push(hall);
  const tieBreak = () => rand() - 0.5;
  for (const p of of("clanCastle")) {
    if (!putInFirst(p, (a, b) => a.ring - b.ring || tieBreak())) outside.push(p);
  }
  // Storages near the middle, no two in a room while there's another to go to.
  for (const p of of("storage").sort(bySize)) {
    if (!putInFirst(p, (a, b) => a.storages - b.storages || a.ring - b.ring || tieBreak())) {
      outside.push(p);
    }
  }
  // Defenses spread through the rooms, biggest first so they pack.
  for (const p of of("defense").sort(bySize)) {
    if (!putInFirst(p, (a, b) => a.defenses - b.defenses || a.ring - b.ring || tieBreak())) {
      outside.push(p);
    }
  }
  // Support buildings fill what's left inside, from the middle out; the rest go outside.
  for (const p of of("support").sort(bySize)) {
    if (!putInFirst(p, (a, b) => a.ring - b.ring || tieBreak())) outside.push(p);
  }

  const inside = placements.length;

  const items = new Map(pieces.map((p) => [p.item.id, p.item]));
  const sizeOf = (id: number) => items.get(id)?.size ?? 1;
  const mid = LAYOUT_SIZE / 2;

  // Support buildings left over ring the walls, spread around every side.
  const inBox = (x: number, y: number, size: number) =>
    x + size > origin && y + size > origin && x < origin + span && y < origin + span;
  outside.sort(bySize).forEach((p, k) => {
    const size = p.piece.size;
    const grid = occupancy(placements, sizeOf);
    const target = (k * 137.5 * Math.PI) / 180;
    let best: { x: number; y: number; score: number } | null = null;
    for (let y = 0; y + size <= LAYOUT_SIZE; y++) {
      for (let x = 0; x + size <= LAYOUT_SIZE; x++) {
        if (inBox(x, y, size) || !fits(grid, size, x, y)) continue;
        const cx = x + size / 2 - mid;
        const cy = y + size / 2 - mid;
        const ring = Math.max(Math.abs(cx), Math.abs(cy));
        const turn = Math.abs(
          ((Math.atan2(cy, cx) - target + 3 * Math.PI) % (2 * Math.PI)) - Math.PI,
        );
        const score = ring * 4 + turn;
        if (!best || score < best.score) best = { x, y, score };
      }
    }
    if (best) {
      placements.push({ id: p.piece.item.id, x: best.x, y: best.y });
      roleOf.push(p.role);
    }
  });

  // With everything but walls and traps down, even out what the defenses cover by moving what's
  // inside the walls.
  improveCoverage(placements, inside, roleOf, bundle, townHall, rand, rounds);

  // Walls along the compartments' edges: the outer ring first, then around the middle room, then
  // the dividers from the middle out, as far as the Town Hall's walls go.
  const wall = of("wall")[0]?.piece;
  if (wall) {
    let budget = wall.allowed;
    const laid = new Set<number>();
    const segments: { tiles: number[]; group: number; distance: number }[] = [];
    const tile = (x: number, y: number) => y * LAYOUT_SIZE + x;
    for (let line = 0; line <= side; line++) {
      for (let cell = 0; cell < side; cell++) {
        const along = (k: number) => origin + cell * PITCH + k;
        const at = origin + line * PITCH;
        const horizontal = Array.from({ length: PITCH + 1 }, (_, k) => tile(along(k), at));
        const vertical = Array.from({ length: PITCH + 1 }, (_, k) => tile(at, along(k)));
        const outer = line === 0 || line === side;
        const aroundMiddle = (line === middle || line === middle + 1) && cell === middle;
        const group = outer ? 0 : aroundMiddle ? 1 : 2;
        const distance = Math.abs(line - side / 2) + Math.abs(cell + 0.5 - side / 2);
        segments.push({ tiles: horizontal, group, distance }, { tiles: vertical, group, distance });
      }
    }
    segments.sort((a, b) => a.group - b.group || a.distance - b.distance);
    let walledIn = false;
    for (const group of [0, 1, 2]) {
      const inGroup = segments.filter((s) => s.group === group);
      const cost = (s: (typeof segments)[number]) => s.tiles.filter((t) => !laid.has(t)).length;
      // A ring is only worth laying whole, and dividers only inside a walled base.
      if (group < 2 && inGroup.reduce((sum, s) => sum + cost(s), 0) > budget) continue;
      if (group === 0) walledIn = true;
      if (group === 2 && !walledIn) break;
      for (const segment of inGroup) {
        const needed = cost(segment);
        if (needed > budget) continue;
        for (const t of segment.tiles) {
          if (laid.has(t)) continue;
          laid.add(t);
          budget--;
        }
      }
    }
    for (const t of [...laid].sort((a, b) => a - b)) {
      placements.push({ id: wall.item.id, x: t % LAYOUT_SIZE, y: Math.floor(t / LAYOUT_SIZE) });
      roleOf.push("wall");
    }
  }

  // Traps spaced apart on free ground inside the walls (or near them, when it's full).
  const traps = of("trap").sort(bySize);
  const trapSpots: { x: number; y: number }[] = [];
  for (const p of traps) {
    const size = p.piece.size;
    const grid = occupancy(placements, sizeOf);
    let best = null as { x: number; y: number; score: number } | null;
    for (const margin of [0, 3]) {
      for (let y = origin - margin; y + size <= origin + span + margin; y++) {
        for (let x = origin - margin; x + size <= origin + span + margin; x++) {
          if (!fits(grid, size, x, y)) continue;
          const nearest = Math.min(
            LAYOUT_SIZE,
            ...trapSpots.map((s) => Math.hypot(s.x - x, s.y - y)),
          );
          const score = nearest + rand() * 0.5;
          if (!best || score > best.score) best = { x, y, score };
        }
      }
      if (best) break;
    }
    if (best) {
      placements.push({ id: p.piece.item.id, x: best.x, y: best.y });
      roleOf.push("trap");
      trapSpots.push(best);
    }
  }

  // One-way defenses point out, away from the Town Hall.
  for (const placement of placements) {
    const item = items.get(placement.id);
    const step = item?.attack?.aimStepDegrees;
    if (!item || !step) continue;
    const size = item.size ?? 1;
    const bearing =
      (Math.atan2(placement.x + size / 2 - mid, -(placement.y + size / 2 - mid)) * 180) / Math.PI;
    const facing = (((Math.round(bearing / step) * step) % 360) + 360) % 360;
    if (facing % FACING_STEP === 0 && facing > 0) placement.facing = facing;
  }

  return placements;
}

/**
 * Swaps buildings of the same size inside the walls, keeping a swap when the defenses cover every
 * building, outside ones included, at least as well: first the least covered building, then on average. For speed, a
 * defense reaches a building when its range touches the ground around it; one-way defenses, which
 * aren't pointed yet, are left out.
 */
function improveCoverage(
  placements: Placement[],
  /** Placements before this index are inside the walls, and can move. */
  inside: number,
  roles: LayoutRole[],
  bundle: GameDataBundle,
  townHall: number,
  rand: () => number,
  rounds: number,
) {
  const items = new Map(bundle.items.map((item) => [item.id, item]));
  const sizes = placements.map((p) => items.get(p.id)?.size ?? 1);
  const modes = placements.map((p) => {
    const item = items.get(p.id);
    const defense = item && defenseOf(item, townHall);
    return defense && !defense.skipped && !defense.arc ? defense.normal : null;
  });
  const sources = modes.flatMap((mode, index) => (mode ? [{ mode, index }] : []));
  const score = () => {
    let least = Number.POSITIVE_INFINITY;
    let total = 0;
    for (const [index, p] of placements.entries()) {
      const size = sizes[index] ?? 1;
      // The centres of the tiles around it, as a box.
      const left = Math.max(0.5, p.x - 0.5);
      const top = Math.max(0.5, p.y - 0.5);
      const right = Math.min(LAYOUT_SIZE - 0.5, p.x + size + 0.5);
      const bottom = Math.min(LAYOUT_SIZE - 0.5, p.y + size + 0.5);
      let ground = 0;
      let air = 0;
      for (const { mode, index: from } of sources) {
        const source = placements[from] as Placement;
        const half = (sizes[from] ?? 1) / 2;
        const cx = source.x + half;
        const cy = source.y + half;
        const near = Math.hypot(
          cx - Math.min(Math.max(cx, left), right),
          cy - Math.min(Math.max(cy, top), bottom),
        );
        const far = Math.hypot(Math.max(cx - left, right - cx), Math.max(cy - top, bottom - cy));
        if (near > mode.range || far < (mode.minRange ?? 0)) continue;
        if (mode.ground) ground++;
        if (mode.air) air++;
      }
      least = Math.min(least, ground, air);
      total += Math.min(ground, 12) + Math.min(air, 12);
    }
    return placements.length ? least * 1000 + total / placements.length : 0;
  };
  const movable = placements
    .map((_, index) => ({ index, size: sizes[index] ?? 1 }))
    .filter(({ index }) => index < inside && roles[index] !== "townHall");
  if (movable.length < 2) return;
  let current = score();
  for (let round = 0; round < rounds; round++) {
    const a = movable[Math.floor(rand() * movable.length)];
    const sameSize = movable.filter((m) => a && m.size === a.size && m.index !== a.index);
    const b = sameSize[Math.floor(rand() * sameSize.length)];
    if (!a || !b) continue;
    const pa = placements[a.index] as Placement;
    const pb = placements[b.index] as Placement;
    if (pa.id === pb.id) continue;
    const swap = () => {
      [pa.x, pb.x] = [pb.x, pa.x];
      [pa.y, pb.y] = [pb.y, pa.y];
    };
    swap();
    const next = score();
    if (next >= current) current = next;
    else swap();
  }
}
