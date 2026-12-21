import type { GameDataBundle, GemScale, Resource, Village } from "@cocoon/game-data";

/**
 * Gems for an amount on a price scale (seconds, or a resource): the scale's price at each point
 * it states, and along the straight line between the points around it in between. Below the first
 * point it's that point's price; past the last, the last stretch carries on (with one point, the
 * price goes up in proportion). Rounded to whole gems, at least one for anything at all.
 *
 * The game states only the points; the line between them is an estimate.
 */
export function gemsOnScale(scale: GemScale, amount: number): number {
  if (!(amount > 0) || scale.length === 0) return 0;
  const first = scale[0] as GemScale[number];
  if (amount <= first.at) return first.gems;
  let below = first;
  for (const point of scale.slice(1)) {
    if (amount <= point.at) return Math.max(1, Math.round(along(below, point, amount)));
    below = point;
  }
  const before = scale.at(-2);
  const gems = before ? along(before, below, amount) : (below.gems * amount) / below.at;
  return Math.max(1, Math.round(gems));
}

const along = (a: GemScale[number], b: GemScale[number], amount: number) =>
  a.gems + ((b.gems - a.gems) * (amount - a.at)) / (b.at - a.at);

/** Gems to finish an upgrade with `seconds` left now, or null when the game data has no prices. */
export function gemsToFinish(
  bundle: GameDataBundle,
  seconds: number,
  village: Village = "home",
): number | null {
  const scale = bundle.gemPrices?.time[village];
  return scale ? gemsOnScale(scale, seconds) : null;
}

/** Gems to buy an amount of a resource, or null when the game sells it for no gems it states. */
export function gemsForResource(
  bundle: GameDataBundle,
  resource: Resource,
  amount: number,
): number | null {
  const scale = bundle.gemPrices?.resources[resource];
  return scale ? gemsOnScale(scale, amount) : null;
}
