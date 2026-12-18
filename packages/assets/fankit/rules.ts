/**
 * Hand-written knowledge about how the Fan Kit names its images. The matcher (match.ts) handles
 * the common shapes; this file covers the exceptions. Fan Kit titles are written by hand, so expect
 * to add an alias here now and then when `pnpm fankit:sync` reports an item without art.
 */

/**
 * Words an image title may start with before the item's name, e.g. `Building_HV_`, `Troop_HV_`,
 * `Icon_HV_Hero_Pets_`, `Hero_Equipment_BK_`. Anything else in front (Multi_, Merged_, Super_,
 * Marketing_, TH19_, a skin or event name) means a different item or a promotional render.
 */
export const PREFIX = new RegExp(
  `^(${[
    "",
    "building( hv)?",
    "troop( hv)?",
    "siege machine( hv)?",
    "siegemachine",
    "hero( hv)?",
    "hero pet( hv)?",
    "icon( hv)?( (spell|dark spell|hero pets|hero|siege machine))?",
    "(hero equipe?ment|heroequipment|herogear|icon gear)( (bk|aq|bq|gw|rc|mp|royalchampion))?",
  ].join("|")})$`,
);

/** Words between the name and the level that don't change what the image shows. */
export const NOISE = new Set(["hv", "troop", "equipment"]);

/** Words that introduce a level: `level_3`, `lvl3`, `lvl_3`, and a typo or two seen in titles. */
export const LEVEL_MARKERS = new Set(["level", "levell", "lvl", "lv", "vl"]);

/**
 * Words allowed after the level, with how much they count against an image (lower wins). A plain
 * `..._level_5` beats `..._level_5_full`; any word not listed here rules the image out (`_empty`,
 * `_background`, `_marketing`, a skin name...).
 */
export const SUFFIX_PENALTY: Record<string, number> = {
  new: 0,
  noshadow: 0.2,
  noshadows: 0.2,
  full: 0.5,
  shadow: 0.4,
  withshadow: 0.4,
  grass: 1,
};

/** Extra names for items whose Fan Kit titles don't follow their in-game name. */
export const ALIASES: Record<string, string[]> = {
  "archer-queen": ["acherqueen"],
  "builders-hut": ["builderhut"],
  "multi-archer-tower": ["mergedarchertower"],
  "super-wizard-tower": ["mergedwizardtower"],
  "henchmen-puppet": ["henchman"],
  "meteor-staff": ["meteoritesceptre"],
  "metal-pants": ["ironpants"],
  // A dumbbell: "pumping iron".
  "noble-iron": ["powerpump"],
  "stick-horse": ["stickfirehorse"],
  "hog-rider-puppet": ["hogriderdoll"],
  "action-figure": ["wweactionfigure"],
  "healing-spell": ["heal"],
  // "B.O.B's Hut" compacts to "bobshut"; the title is `Building_HV_B.O.B_Hut`.
  "bobs-hut": ["bobhut"],
  headhunter: ["headhunterr"],
  "resource-gems": ["gem"],
};

/**
 * Titles that don't follow the usual shape at all, with the item they show. The `level` group is
 * the level; without one, the image is level 0 (not of one level).
 */
export const SPECIAL_TITLES: { pattern: RegExp; key: string }[] = [
  // Newer Town Halls: `TH17_HV_01`, `TH18_01`, `th19_building_ingame`.
  { pattern: /^th(?<level>\d+)_(hv_)?(01|building_ingame)$/i, key: "town-hall" },
  // The Spell Tower is shown with each spell it can hold; Rage is its default.
  { pattern: /^Building_HV_Spell_Tower_level_(?<level>\d+)_Rage_1_1$/i, key: "spell-tower" },
  // CAT: the Cannon/Archer Tower, which became the Multi-Gear Tower.
  { pattern: /^CAT_cannon_multi_gear_lvl(?<level>\d+)$/i, key: "multi-gear-tower" },
  { pattern: /^HeroGear_GW_Olympic_Torch/i, key: "heroic-torch" },
  // Filed as a decoration, but it's the building.
  { pattern: /^Decoration_HV_Sour_Elixir_Cauldron$/i, key: "sour-elixir-cauldron" },
];

/**
 * Images known to work better than the rules would pick, by title. `_1` resource icons are a tiny
 * coin or drop in a big empty square; `_2` fills more of it. If a title disappears, the rules pick
 * as usual.
 */
export const PREFERRED_TITLES = new Set([
  "Icon_HV_Resource_Gold_2",
  "Icon_HV_Resource_Elixir_2",
  "Icon_HV_Resource_Dark_Elixir_2",
]);

/** Images never to use, by title: they have a caption bar baked in, for example. */
export const EXCLUDED_TITLES = new Set(["Building_HV_Army_Camp_level_01"]);

/** Art keys that aren't game-data items: resources, as `resourceArtKey` names them. */
export const RESOURCES: { key: string; name: string }[] = [
  { key: "resource-gold", name: "Gold" },
  { key: "resource-elixir", name: "Elixir" },
  { key: "resource-dark-elixir", name: "Dark Elixir" },
  { key: "resource-gems", name: "Gems" },
  { key: "resource-shiny-ore", name: "Shiny Ore" },
  { key: "resource-glowy-ore", name: "Glowy Ore" },
  { key: "resource-starry-ore", name: "Starry Ore" },
];

/** Resource icons are always `Icon_HV_Resource_<Name>`; a bare "Gold" could be anything. */
export const RESOURCE_PREFIX = /^icon hv resources?$/;
