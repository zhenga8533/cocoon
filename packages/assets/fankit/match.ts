/**
 * Matches Fan Kit image titles to game items and levels. Pure: sync.ts does the fetching.
 *
 * Titles look like `Building_HV_Archer_Tower_level_12`, `Troop_HV_Goblin_lvl10`,
 * `Icon_HV_Spell_Lightning_new` or `Hero_Equipment_BK_Rage_Vial`: a known prefix, the item's name,
 * an optional level, then a few known words. See rules.ts for what counts as each part.
 */
import { ART_FILE, type ArtMap, FANKIT_CDN } from "../src/index.ts";
import {
  ALIASES,
  EXCLUDED_TITLES,
  LEVEL_MARKERS,
  NOISE,
  PREFERRED_TITLES,
  PREFIX,
  RESOURCE_PREFIX,
  RESOURCES,
  SPECIAL_TITLES,
  SUFFIX_PENALTY,
} from "./rules.ts";

/** One image from the Fan Kit's listing. */
export interface FanKitAsset {
  title: string;
  width: number;
  height: number;
  /** The CDN URL, e.g. `https://media.ffycdn.net/eu/supercell/<id>.png?width={width}`. */
  url: string;
}

/** Something that can have art: a game item or a resource. */
export interface ArtItem {
  key: string;
  /** Names a title may use, lowercase with everything but letters and digits removed. */
  names: string[];
  /** What may come before the name in a title, as space-separated words. */
  prefix: RegExp;
}

export interface TitleMatch {
  key: string;
  /** 0 when the image isn't of one level. */
  level: number;
  /** How far the image is from a plain icon of that item and level; lower is better. */
  penalty: number;
}

const compact = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Home village items and resources, with the names their images may go by. */
export function artItems(items: { key: string; name: string; kind: string; village: string }[]) {
  const result: ArtItem[] = items
    .filter((item) => item.village === "home")
    .map((item) => {
      const names = [compact(item.name), ...(ALIASES[item.key] ?? [])];
      // Spells are titled `Icon_HV_Spell_Lightning`, without "Spell" after the name.
      if (item.kind === "spell") names.push(compact(item.name.replace(/ spell$/i, "")));
      return { key: item.key, names, prefix: PREFIX };
    });
  for (const resource of RESOURCES) {
    result.push({
      key: resource.key,
      names: [compact(resource.name), ...(ALIASES[resource.key] ?? [])],
      prefix: RESOURCE_PREFIX,
    });
  }
  return result;
}

/** A title as lowercase words and numbers: `Building_HV_Bomb_level_1&2` → building hv bomb level 1 to 2. */
export function tokenize(title: string): string[] {
  const cleaned = title
    .trim()
    .replace(/(\d+)\s*\.?\s*&\s*(\d+)/g, "$1 to $2")
    .replace(/([a-z])(levell?|lvl)(?=[\s_\-\d]|$)/gi, "$1 $2")
    .toLowerCase();
  return cleaned.match(/[a-z]+|\d+/g) ?? [];
}

const isNumber = (token: string | undefined) => token !== undefined && /^\d+$/.test(token);

/** Reads what follows the name: an optional level, then words that only cost a penalty. */
function readRest(rest: string[]): { level: number; penalty: number } | null {
  let k = 0;
  while (k < rest.length && NOISE.has(rest[k] as string)) k++;
  let level = 0;
  if (LEVEL_MARKERS.has(rest[k] as string) && isNumber(rest[k + 1])) {
    level = Number(rest[k + 1]);
    k += 2;
    // A range (`level_1&2`) starts at its first level; later levels fall back to it anyway.
    if (rest[k] === "to" && isNumber(rest[k + 1])) k += 2;
  }
  if (level > 99) return null;
  let penalty = 0;
  let variant = false;
  for (; k < rest.length; k++) {
    const token = rest[k] as string;
    if (isNumber(token)) {
      // `_2k`, `_4k`: an export size, not a variant.
      if (rest[k + 1] === "k") {
        k++;
        continue;
      }
      // A bare number is a variant or pose (`Troop_HV_Valkyrie_3`), never a level: prefer the first.
      if (variant) return null;
      variant = true;
      penalty += Math.min(Number(token), 9) * 0.1;
    } else if (token === "with" && rest[k + 1] === "base") {
      penalty += 1;
      k++;
    } else if (token in SUFFIX_PENALTY) {
      penalty += SUFFIX_PENALTY[token] as number;
    } else if (!NOISE.has(token)) {
      return null;
    }
  }
  return { level, penalty };
}

/** Every item and level a title could be an image of (usually none, at most a few). */
export function matchTitle(title: string, items: ArtItem[]): TitleMatch[] {
  const matches: TitleMatch[] = [];
  for (const { pattern, key } of SPECIAL_TITLES) {
    const found = pattern.exec(title.trim());
    if (found && items.some((item) => item.key === key)) {
      matches.push({ key, level: Number(found.groups?.level ?? 0), penalty: 0 });
    }
  }
  const tokens = tokenize(title);
  for (const item of items) {
    for (const name of item.names) {
      for (let i = 0; i < tokens.length; i++) {
        let joined = "";
        let end = i;
        while (end < tokens.length && joined.length < name.length) joined += tokens[end++];
        if (joined !== name) continue;
        const prefix = tokens.slice(0, i).join(" ");
        if (!item.prefix.test(prefix)) continue;
        const rest = readRest(tokens.slice(end));
        if (!rest) continue;
        // Icons are made to be shown small; prefer them over renders when neither has a level.
        const icon = rest.level === 0 && prefix.startsWith("icon") ? -0.3 : 0;
        matches.push({ key: item.key, level: rest.level, penalty: rest.penalty + icon });
      }
    }
  }
  return matches;
}

/** The file name on the CDN, or null for a URL somewhere else or a format icons can't use. */
export function fileOf(url: string): string | null {
  const path = url.split("?")[0] ?? "";
  if (!path.startsWith(FANKIT_CDN)) return null;
  const file = path.slice(FANKIT_CDN.length);
  return ART_FILE.test(file) ? file : null;
}

interface Pick {
  file: string;
  title: string;
  score: number;
  side: number;
}

/** Picks the best image for every item and level and writes them as an art map. */
export function buildArtMap(assets: FanKitAsset[], items: ArtItem[]): ArtMap {
  const best = new Map<string, Map<number, Pick>>();
  for (const asset of assets) {
    const file = fileOf(asset.url);
    if (!file || EXCLUDED_TITLES.has(asset.title.trim())) continue;
    const side = Math.min(asset.width, asset.height);
    // Banners and scenes (a 16:9 "Town Hall") aren't icons, whatever their title says.
    if (Math.max(asset.width, asset.height) > side * 1.6) continue;
    for (const match of matchTitle(asset.title, items)) {
      // Tiny images look blurry even as small icons.
      const preferred = PREFERRED_TITLES.has(asset.title.trim()) ? -10 : 0;
      const score = match.penalty + (side < 96 ? 1.5 : 0) + preferred;
      const levels = best.get(match.key) ?? new Map<number, Pick>();
      best.set(match.key, levels);
      const current = levels.get(match.level);
      const pick = { file, title: asset.title, score, side: Math.min(side, 256) };
      if (!current || better(pick, current)) levels.set(match.level, pick);
    }
  }
  const icons: ArtMap["icons"] = {};
  for (const key of [...best.keys()].sort()) {
    const levels = best.get(key) as Map<number, Pick>;
    icons[key] = Object.fromEntries(
      [...levels.entries()].sort(([a], [b]) => a - b).map(([level, pick]) => [level, pick.file]),
    );
  }
  return { version: 1, icons };
}

/** Lower score, then a bigger image (up to 256 px), then the title, so the result is stable. */
function better(a: Pick, b: Pick): boolean {
  if (a.score !== b.score) return a.score < b.score;
  if (a.side !== b.side) return a.side > b.side;
  return a.title < b.title;
}
