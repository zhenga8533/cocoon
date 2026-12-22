import { townHallLevelOf } from "@cocoon/core";
import type { GameDataBundle, Village } from "@cocoon/game-data";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { BrickWall, Coins, Gem, Hammer, LayoutGrid, RotateCw, Swords, Zap } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Loader } from "../components/Loader";
import { useGameData } from "../gameData";
import { currentVillage } from "../planner/live";
import { BUILDER_BASE_PARAM } from "../planner/views";
import { ArmyBuilder } from "../tools/ArmyBuilder";
import { EquipmentPlanner } from "../tools/EquipmentPlanner";
import { GemCalculator } from "../tools/GemCalculator";
import { Layouts } from "../tools/Layouts";
import { LootCalculator } from "../tools/LootCalculator";
import { SpellCalculator } from "../tools/SpellCalculator";
import { VillagePicker } from "../tools/VillagePicker";
import type { ToolsSearch, ToolView } from "../tools/views";
import { WallCalculator } from "../tools/WallCalculator";
import { Button } from "../ui/Button";
import { Tabs } from "../ui/Tabs";
import { useTitle } from "../useTitle";
import { useCurrentVillage } from "../villages";

const VIEW_TABS = [
  { value: "army", label: <TabLabel icon={<Swords />}>Army</TabLabel> },
  { value: "spells", label: <TabLabel icon={<Zap />}>Spells</TabLabel> },
  { value: "walls", label: <TabLabel icon={<BrickWall />}>Walls</TabLabel> },
  { value: "loot", label: <TabLabel icon={<Coins />}>Loot</TabLabel> },
  { value: "gems", label: <TabLabel icon={<Gem />}>Gems</TabLabel> },
  { value: "equipment", label: <TabLabel icon={<Hammer />}>Equipment</TabLabel> },
  { value: "layouts", label: <TabLabel icon={<LayoutGrid />}>Layouts</TabLabel> },
] as const;

const TITLES: Record<ToolView, string> = {
  army: "Army builder",
  spells: "Spell calculator",
  walls: "Wall calculator",
  loot: "Loot calculator",
  gems: "Gem calculator",
  equipment: "Equipment ore planner",
  layouts: "Base layouts",
};

/** Calculators that work from the game's own data. */
export function ToolsPage() {
  const search: ToolsSearch = useSearch({ from: "/tools" });
  const view = search.view ?? "army";
  const navigate = useNavigate({ from: "/tools" });
  const gameData = useGameData();
  useTitle(TITLES[view]);

  return (
    <>
      <section className="flex flex-col gap-1">
        <h1 className="text-4xl text-game">Tools</h1>
        <p className="text-muted">Calculators that work from the game's own data.</p>
      </section>
      {gameData.data && (
        <VillagePicker
          bundle={gameData.data}
          // The picked village's own Town Hall, over one chosen for the village before.
          onPick={() =>
            navigate({
              search: (prev) => ({ ...prev, th: undefined }),
              replace: true,
              resetScroll: false,
            })
          }
        />
      )}
      <Tabs
        label="Tools"
        variant="underline"
        value={view}
        onValueChange={(next) =>
          navigate({
            search: (prev) => ({ ...prev, view: next === "army" ? undefined : next }),
            resetScroll: false,
          })
        }
        tabs={VIEW_TABS}
      >
        {gameData.isError && (
          <p className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4 text-danger">
            Couldn't load the game data.
            <Button variant="secondary" size="sm" onClick={() => gameData.refetch()}>
              <RotateCw aria-hidden />
              Try again
            </Button>
          </p>
        )}
        {gameData.isPending && <Loader label="Loading game data…" />}
        {gameData.data && <Tool bundle={gameData.data} view={view} search={search} />}
      </Tabs>
    </>
  );
}

function Tool({
  bundle,
  view,
  search,
}: {
  bundle: GameDataBundle;
  view: ToolView;
  search: ToolsSearch;
}) {
  const navigate = useNavigate({ from: "/tools" });
  const maxTownHall = bundle.items.find((i) => i.key === "town-hall")?.levels.length ?? 1;
  const picked = useCurrentVillage();
  // As it is now, with the upgrades that finished since the export.
  const saved = useMemo(
    () => picked && { ...picked, village: currentVillage(bundle, picked) },
    [bundle, picked],
  );
  // The picked village's Town Hall, unless the URL names one.
  const villageHall = saved ? townHallLevelOf(bundle, saved.village) : 0;
  const townHall = Math.min(maxTownHall, search.th ?? (villageHall || maxTownHall));
  const setTownHall = (th: number) =>
    navigate({ search: (prev) => ({ ...prev, th }), replace: true, resetScroll: false });

  const side: Village = search.village === BUILDER_BASE_PARAM ? "builderBase" : "home";
  const setSide = (next: Village) =>
    navigate({
      search: (prev) => ({
        ...prev,
        village: next === "builderBase" ? BUILDER_BASE_PARAM : undefined,
      }),
      replace: true,
      resetScroll: false,
    });

  // What's typed into a tool belongs to the village it was filled in from.
  const key = saved ? `${saved.id} ${saved.savedAt}` : "none";
  const sides = { village: side, onVillageChange: setSide };
  const props = { bundle, townHall, maxTownHall, onTownHallChange: setTownHall };
  if (view === "walls") return <WallCalculator key={key} {...props} {...sides} saved={saved} />;
  if (view === "spells") return <SpellCalculator key={key} {...props} saved={saved} />;
  if (view === "loot") {
    return (
      <LootCalculator
        key={key}
        {...props}
        warBase={search.war}
        onWarBaseChange={(war) =>
          navigate({ search: (prev) => ({ ...prev, war }), replace: true, resetScroll: false })
        }
      />
    );
  }
  if (view === "gems") return <GemCalculator bundle={bundle} />;
  if (view === "equipment") return <EquipmentPlanner key={key} {...props} saved={saved} />;
  if (view === "layouts") {
    return (
      <Layouts {...props} {...sides} saved={saved} layoutId={search.layout} share={search.share} />
    );
  }
  return (
    <ArmyBuilder
      {...props}
      army={search.army ?? ""}
      clanCastle={search.cc ?? ""}
      onChange={(codes) =>
        navigate({
          search: (prev) => ({
            ...prev,
            army: codes.army || undefined,
            cc: codes.clanCastle || undefined,
          }),
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}

function TabLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <>
      <span aria-hidden className="contents">
        {icon}
      </span>
      {children}
    </>
  );
}
