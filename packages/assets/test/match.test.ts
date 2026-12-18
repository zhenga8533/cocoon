import { describe, expect, it } from "vitest";
import { artItems, buildArtMap, fileOf, matchTitle, tokenize } from "../fankit/match";
import { FANKIT_CDN } from "../src/index";

const items = artItems([
  { key: "archer-tower", name: "Archer Tower", kind: "building", village: "home" },
  { key: "multi-archer-tower", name: "Multi-Archer Tower", kind: "building", village: "home" },
  { key: "elixir-storage", name: "Elixir Storage", kind: "building", village: "home" },
  { key: "dark-elixir-storage", name: "Dark Elixir Storage", kind: "building", village: "home" },
  { key: "elixir-collector", name: "Elixir Collector", kind: "building", village: "home" },
  { key: "town-hall", name: "Town Hall", kind: "building", village: "home" },
  { key: "bomb", name: "Bomb", kind: "trap", village: "home" },
  { key: "barbarian", name: "Barbarian", kind: "troop", village: "home" },
  { key: "golem", name: "Golem", kind: "troop", village: "home" },
  { key: "pekka", name: "P.E.K.K.A", kind: "troop", village: "home" },
  { key: "lightning-spell", name: "Lightning Spell", kind: "spell", village: "home" },
  { key: "barbarian-king", name: "Barbarian King", kind: "hero", village: "home" },
  { key: "mighty-yak", name: "Mighty Yak", kind: "pet", village: "home" },
  { key: "rage-vial", name: "Rage Vial", kind: "equipment", village: "home" },
  { key: "spell-tower", name: "Spell Tower", kind: "building", village: "home" },
  { key: "multi-gear-tower", name: "Multi-Gear Tower", kind: "building", village: "home" },
  { key: "bobs-hut", name: "B.O.B's Hut", kind: "building", village: "home" },
  { key: "healer", name: "Healer", kind: "troop", village: "home" },
  { key: "healing-spell", name: "Healing Spell", kind: "spell", village: "home" },
  { key: "hog-rider-puppet", name: "Hog Rider Puppet", kind: "equipment", village: "home" },
  { key: "heroic-torch", name: "Heroic Torch", kind: "equipment", village: "home" },
  { key: "noble-iron", name: "Noble Iron", kind: "equipment", village: "home" },
  { key: "sour-elixir-cauldron", name: "Sour Elixir Cauldron", kind: "building", village: "home" },
  { key: "cannon-bb", name: "Cannon", kind: "building", village: "builderBase" },
]);

const match = (title: string) => matchTitle(title, items).map((m) => `${m.key}@${m.level}`);

describe("tokenize", () => {
  it("splits words, numbers, ranges and glued level markers", () => {
    expect(tokenize("Building_HV_Bomb_level_1&2")).toEqual([
      "building",
      "hv",
      "bomb",
      "level",
      "1",
      "to",
      "2",
    ]);
    expect(tokenize("Building_HV_elixir_Collectorlevel_17")).toEqual([
      "building",
      "hv",
      "elixir",
      "collector",
      "level",
      "17",
    ]);
    expect(tokenize("X-Bow_lvl12_2k")).toEqual(["x", "bow", "lvl", "12", "2", "k"]);
  });
});

describe("matchTitle", () => {
  it("reads the common shapes", () => {
    expect(match("Building_HV_Archer_Tower_level_12")).toEqual(["archer-tower@12"]);
    expect(match("Building_HV_Army_Camp_level_09")).toEqual([]);
    expect(match("Troop_HV_Golem_lvl15")).toEqual(["golem@15"]);
    expect(match("golem_lvl16")).toEqual(["golem@16"]);
    expect(match("pekka_lvl_14")).toEqual(["pekka@14"]);
    expect(match("Building_HV_elixir_Collectorlevel_17")).toEqual(["elixir-collector@17"]);
    expect(match("Building_HV_Bomb_level_13&14")).toEqual(["bomb@13"]);
  });

  it("reads level-less icons and renders", () => {
    expect(match("Icon_HV_Spell_Lightning_new")).toEqual(["lightning-spell@0"]);
    expect(match("Icon_HV_Hero_Pets_Mighty_Yak")).toEqual(["mighty-yak@0"]);
    expect(match("Hero_Pet_HV_Mighty_Yak_1")).toEqual(["mighty-yak@0"]);
    expect(match("Hero_Equipment_BK_Rage_Vial")).toEqual(["rage-vial@0"]);
    expect(match("Barbarian King")).toEqual(["barbarian-king@0"]);
  });

  it("treats a bare number as a variant, not a level", () => {
    expect(match("Troop_HV_Barbarian_3")).toEqual(["barbarian@0"]);
    expect(match("Building_HV_Town_Hall_level_14_2")).toEqual(["town-hall@14"]);
  });

  it("reads the newer Town Hall titles", () => {
    expect(match("TH17_HV_01")).toEqual(["town-hall@17"]);
    expect(match("TH18_01")).toEqual(["town-hall@18"]);
    expect(match("TH17_HV_02")).toEqual([]);
  });

  it("knows items the Fan Kit titles by another name", () => {
    expect(match("Hero_Equipment_RC_Hog_Rider_Doll")).toEqual(["hog-rider-puppet@0"]);
    expect(match("HeroGear_GW_Olympic_Torch_hh0000")).toEqual(["heroic-torch@0"]);
    expect(match("Hero_Equipment_MP_PowerPump")).toEqual(["noble-iron@0"]);
    expect(match("Decoration_HV_Sour_Elixir_Cauldron")).toEqual(["sour-elixir-cauldron@0"]);
    expect(match("Icon_HV_Spell_Heal")).toEqual(["healing-spell@0"]);
    expect(match("Icon_CC_Spell_Heal")).toEqual([]);
    expect(match("Healer_lvl_11")).toEqual(["healer@11"]);
    expect(match("Building_HV_B.O.B_Hut")).toEqual(["bobs-hut@0"]);
    expect(match("Building_HV_Spell_Tower_level_2_Rage_1_1")).toEqual(["spell-tower@2"]);
    expect(match("Building_HV_Spell_Tower_level_2_Poison_1_1")).toEqual([]);
    expect(match("CAT_cannon_multi_gear_lvl3")).toEqual(["multi-gear-tower@3"]);
    expect(match("CAT_cannon_lvl1_2k")).toEqual([]);
  });

  it("reads hero portraits as icons, ahead of renders", () => {
    const [portrait] = matchTitle("Icon_HV_Hero_Barbarian_King", items);
    const [render] = matchTitle("Barbarian King", items);
    expect(portrait).toMatchObject({ key: "barbarian-king", level: 0 });
    expect(portrait?.penalty).toBeLessThan(render?.penalty ?? 0);
    expect(match("Icon_HV_Hero_Barbarian_King_Fist")).toEqual([]);
  });

  it("doesn't confuse items whose names contain each other", () => {
    expect(match("Building_HV_Dark_Elixir_Storage_level_12")).toEqual(["dark-elixir-storage@12"]);
    expect(match("Building_HV_Multi_Archer_Tower_level_4")).toEqual(["multi-archer-tower@4"]);
    expect(match("Building_HV_Merged_Archer_Tower_level_3")).toEqual(["multi-archer-tower@3"]);
    expect(match("Barbarian King_02")).toEqual(["barbarian-king@0"]);
    expect(match("Troop_HV_Ice_Golem_9")).toEqual([]);
    expect(match("Building_HV_Bomb_Tower_level_3")).toEqual([]);
  });

  it("skips builder base, clan capital, promos and odd variants", () => {
    expect(match("Building_BB_Archer_Tower _Range_level_9")).toEqual([]);
    expect(match("Building_CC_Cannon_level_2")).toEqual([]);
    expect(match("TH19_Barbarian_Render_Top")).toEqual([]);
    expect(match("winterhunt_bk_pose01")).toEqual([]);
    expect(match("Building_HV_Elixir_Storage_level_19_empty")).toEqual([]);
    expect(match("Marketing_inferno_tower_lvl12_Orb_4k")).toEqual([]);
  });

  it("prefers plain images over variants", () => {
    const [plain] = matchTitle("Building_HV_Town_Hall_level_14", items);
    const [variant] = matchTitle("Building_HV_Town_Hall_level_14_2", items);
    const [full] = matchTitle("Building_HV_Elixir_Storage_level_19_full", items);
    expect(plain?.penalty).toBeLessThan(variant?.penalty ?? 0);
    expect(plain?.penalty).toBeLessThan(full?.penalty ?? 0);
  });
});

describe("fileOf", () => {
  it("keeps CDN images and drops everything else", () => {
    expect(fileOf(`${FANKIT_CDN}B7TEsdJuRiM2DfHYpiwU.png?width={width}`)).toBe(
      "B7TEsdJuRiM2DfHYpiwU.png",
    );
    expect(fileOf(`${FANKIT_CDN}B7TEsdJuRiM2DfHYpiwU.mp4?width={width}`)).toBeNull();
    expect(fileOf("https://example.com/eu/supercell/B7TEsdJuRiM2DfHYpiwU.png")).toBeNull();
  });
});

describe("buildArtMap", () => {
  const asset = (title: string, id: string, width = 290, height = width) => ({
    title,
    width,
    height,
    url: `${FANKIT_CDN}${id}.png?width={width}`,
  });

  it("picks the best image per item and level, sorted", () => {
    const map = buildArtMap(
      [
        asset("Building_HV_Archer_Tower_level_2_2", "variant2"),
        asset("Building_HV_Archer_Tower_level_2", "plain02"),
        asset("Building_HV_Archer_Tower_level_1", "tiny01", 60),
        asset("Building_HV_Archer_Tower_level_1_2", "bigger1"),
        asset("Town Hall", "banner", 1920, 1080),
        asset("Icon_HV_Spell_Lightning_new", "light1", 120),
        asset("Icon_HV_Resource_Gold_1", "gold01", 500),
        asset("Icon_HV_Resource_Gold_2", "gold02", 500),
      ],
      items,
    );
    expect(map).toEqual({
      version: 1,
      icons: {
        "archer-tower": { 1: "bigger1.png", 2: "plain02.png" },
        "lightning-spell": { 0: "light1.png" },
        "resource-gold": { 0: "gold02.png" },
      },
    });
    expect(Object.keys(map.icons)).toEqual(["archer-tower", "lightning-spell", "resource-gold"]);
  });
});
