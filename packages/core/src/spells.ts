import type { UpgradeLevel } from "@cocoon/game-data";

/** Room a spell takes and what one cast of it does, from the game data. */
type SpellDamage = NonNullable<UpgradeLevel["spellDamage"]>;

/** Hitpoints one cast takes off a target. */
export const spellHitDamage = (spell: SpellDamage) => (spell.damage ?? 0) * spell.hits;

/**
 * Share of a building's maximum hitpoints the `nth` Earthquake on it takes (from 1). Each one
 * after the first is weaker: a third, a fifth, a seventh… of the first. That falloff is how the
 * game plays rather than a value in its data files.
 */
export function earthquakeShare(spell: SpellDamage, nth: number): number {
  const first = ((spell.buildingPermil ?? 0) * spell.hits) / 1000;
  return first / (2 * nth - 1);
}

/** One way to destroy a building with Lightning and Earthquake spells. */
export interface ZapQuake {
  earthquakes: number;
  lightnings: number;
  /** Spell housing the two take together. */
  space: number;
}

/**
 * The fewest Lightning spells that destroy a building of `hitpoints`, after 0, 1, 2… Earthquakes,
 * for every mix that fits in `maxSpace` and needs fewer Lightning spells than any mix with fewer
 * Earthquakes. Earthquakes take a share of the building's maximum hitpoints, so the order the
 * spells land in doesn't matter. `strikeDamage` is what hero equipment (a Fireball, a Giant
 * Arrow…) takes off on top, as flat hitpoints: a building it destroys alone needs no spell.
 */
export function zapQuake(options: {
  hitpoints: number;
  lightning: SpellDamage;
  earthquake: SpellDamage;
  maxSpace: number;
  lightningSpace: number;
  earthquakeSpace: number;
  strikeDamage?: number;
}): ZapQuake[] {
  const { hitpoints, lightning, earthquake, maxSpace, lightningSpace, earthquakeSpace } = options;
  const strikes = options.strikeDamage ?? 0;
  const zap = spellHitDamage(lightning);
  const plans: ZapQuake[] = [];
  let share = 0;
  let fewest = Infinity;
  for (let earthquakes = 0; earthquakes * earthquakeSpace <= maxSpace; earthquakes++) {
    if (earthquakes > 0) share += earthquakeShare(earthquake, earthquakes);
    const left = hitpoints * (1 - share) - strikes;
    // A hair of slack, so a total that lands exactly on the hitpoints isn't lost to rounding.
    const lightnings = left <= 1e-9 ? 0 : zap > 0 ? Math.ceil(left / zap - 1e-9) : Infinity;
    const space = lightnings * lightningSpace + earthquakes * earthquakeSpace;
    if (space <= maxSpace && lightnings < fewest) {
      plans.push({ earthquakes, lightnings, space });
      fewest = lightnings;
    }
    if (lightnings === 0) break;
  }
  return plans;
}
