import { townHallLevelOf } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { BrickWall, Coins, Gem, Hammer, LayoutGrid, RotateCw, Swords, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { Loader } from "../components/Loader";
import { useGameData } from "../gameData";
import { ArmyBuilder } from "../tools/ArmyBuilder";
import { EquipmentPlanner } from "../tools/EquipmentPlanner";
import { GemCalculator } from "../tools/GemCalculator";
import { Layouts } from "../tools/Layouts";
import { LootCalculator } from "../tools/LootCalculator";
import { SpellCalculator } from "../tools/SpellCalculator";
import type { ToolsSearch, ToolView } from "../tools/views";
import { WallCalculator } from "../tools/WallCalculator";
import { Button } from "../ui/Button";
import { Tabs } from "../ui/Tabs";
import { useTitle } from "../useTitle";
import { useVillages } from "../villages";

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
  // The Town Hall of the village opened last, unless the URL names one.
  const village = useVillages((state) =>
    state.currentId ? state.villages[state.currentId]?.village : undefined,
  );
  const villageHall = village ? townHallLevelOf(bundle, village) : 0;
  const townHall = Math.min(maxTownHall, search.th ?? (villageHall || maxTownHall));
  const setTownHall = (th: number) =>
    navigate({ search: (prev) => ({ ...prev, th }), replace: true, resetScroll: false });

  const props = { bundle, townHall, maxTownHall, onTownHallChange: setTownHall };
  if (view === "walls") return <WallCalculator {...props} />;
  if (view === "spells") return <SpellCalculator {...props} />;
  if (view === "loot") return <LootCalculator {...props} />;
  if (view === "gems") return <GemCalculator bundle={bundle} />;
  if (view === "equipment") return <EquipmentPlanner {...props} />;
  if (view === "layouts") {
    return <Layouts {...props} layoutId={search.layout} share={search.share} />;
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
