import { PlanError, planVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { useMemo } from "react";
import { type SavedVillage, useVillages } from "../villages";
import { BuilderTimeline } from "./BuilderTimeline";
import { ProgressMeters } from "./ProgressMeters";
import { ResourceTiles } from "./ResourceTiles";
import { TimeTiles } from "./TimeTiles";
import { UpgradeTable } from "./UpgradeTable";

export function Planner({ bundle, saved }: { bundle: GameDataBundle; saved: SavedVillage }) {
  const setBuilders = useVillages((state) => state.setBuilders);
  const result = useMemo(() => {
    try {
      return {
        plan: planVillage(
          bundle,
          saved.village,
          saved.builders ? { builders: saved.builders } : {},
        ),
      };
    } catch (err) {
      if (err instanceof PlanError) return { error: err.message };
      throw err;
    }
  }, [bundle, saved.village, saved.builders]);

  if ("error" in result) {
    return (
      <p className="rounded-xl border border-line bg-surface p-5 text-danger">{result.error}</p>
    );
  }
  const { plan } = result;

  return (
    <div className="flex flex-col gap-6">
      <TimeTiles plan={plan} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
        <ProgressMeters plan={plan} />
        <ResourceTiles plan={plan} />
      </div>
      <BuilderTimeline
        plan={plan}
        onBuildersChange={(builders) => setBuilders(saved.id, builders)}
        buildersOverridden={saved.builders !== undefined}
      />
      <UpgradeTable plan={plan} />
      {plan.unknownIds.length > 0 && (
        <p className="text-muted text-sm">
          {plan.unknownIds.length} items in your export aren't in Cocoon's game data yet (newer than
          game {bundle.gameVersion ?? "data"}), so they're left out.
        </p>
      )}
    </div>
  );
}
