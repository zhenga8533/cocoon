import type { CapitalDistrict, ClanCapital } from "@cocoon/game-data";
import type { UnitGroup, UnitProgress } from "./profile";

/** A district's hall as the clan has it: 0 while the district is still locked. */
export interface DistrictProgress {
  district: CapitalDistrict;
  hallLevel: number;
}

export interface CapitalProgress {
  districts: DistrictProgress[];
  /** Hall levels built and hall levels in the game, over every district. */
  hallsDone: number;
  hallsTotal: number;
  /** Troops and spells at the highest level their districts' halls allow. */
  groups: UnitGroup[];
}

/** The highest level of a capital unit a district hall level allows: 0 before it's unlocked. */
export const capitalUnitLevel = (hallLevels: readonly number[], hallLevel: number) =>
  hallLevels.filter((needs) => needs <= hallLevel).length;

/**
 * How far a clan's capital has come. The clan API gives each district's hall level but not its
 * Barracks or Spell Factories, so each troop and spell is shown at the highest level its district's
 * hall allows: the level the clan can have, which is where every clan ends up once it upgrades the
 * buildings its halls open.
 */
export function capitalProgress(
  capital: ClanCapital,
  districts: readonly { id: number; districtHallLevel: number }[],
): CapitalProgress {
  const halls = new Map(districts.map((d) => [d.id, d.districtHallLevel]));
  const progress = capital.districts.map((district) => ({
    district,
    hallLevel: Math.min(halls.get(district.id) ?? 0, district.maxHallLevel),
  }));
  const group = (title: string, kind: "troop" | "spell"): UnitGroup => {
    const units: UnitProgress[] = capital.units
      .filter((unit) => unit.kind === kind)
      .map((unit) => ({
        name: unit.name,
        artKey: unit.key,
        level: capitalUnitLevel(unit.hallLevels, halls.get(unit.districtId) ?? 0),
        maxLevel: unit.hallLevels.length,
      }));
    return {
      title,
      units,
      done: units.reduce((sum, unit) => sum + unit.level, 0),
      total: units.reduce((sum, unit) => sum + unit.maxLevel, 0),
    };
  };
  return {
    districts: progress,
    hallsDone: progress.reduce((sum, d) => sum + d.hallLevel, 0),
    hallsTotal: progress.reduce((sum, d) => sum + d.district.maxHallLevel, 0),
    groups: [group("Troops", "troop"), group("Spells", "spell")],
  };
}
