import { PlanError, planVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { useDeferredValue, useMemo } from "react";
import { type SavedVillage, useVillages } from "../villages";
import { BuilderTimeline } from "./BuilderTimeline";
import { PlanSettingsCard } from "./PlanSettingsCard";
import { ProgressMeters } from "./ProgressMeters";
import { ResourceTiles } from "./ResourceTiles";
import { RushCard } from "./RushCard";
import { BUDGETED, toPlanOptions } from "./settings";
import { TimeTiles } from "./TimeTiles";
import { UpgradeTable } from "./UpgradeTable";

export function Planner({ bundle, saved }: { bundle: GameDataBundle; saved: SavedVillage }) {
  const updateSettings = useVillages((state) => state.updateSettings);
  const settings = saved.settings ?? {};
  // Planning several Town Halls ahead takes a moment: keep typing in the settings responsive.
  const deferred = useDeferredValue(settings);
  const result = useMemo(() => {
    try {
      return { plan: planVillage(bundle, saved.village, toPlanOptions(deferred)) };
    } catch (err) {
      if (err instanceof PlanError) return { error: err.message };
      throw err;
    }
  }, [bundle, saved.village, deferred]);

  if ("error" in result) {
    return (
      <p className="rounded-xl border border-line bg-surface p-5 text-danger">{result.error}</p>
    );
  }
  const { plan } = result;
  const budgeted = Boolean(settings.budgetOn);
  const income = budgeted
    ? Object.fromEntries(BUDGETED.map((r) => [r, settings.budget?.[r]?.perDay ?? 0]))
    : {};
  const unaffordable = plan.schedule.unscheduled.length;

  return (
    <div className="flex flex-col gap-6">
      <PlanSettingsCard
        plan={plan}
        settings={settings}
        onChange={(changes) => updateSettings(saved.id, changes)}
      />
      <TimeTiles plan={plan} />
      {unaffordable > 0 && (
        <p className="rounded-xl border border-line bg-surface p-4 text-danger text-sm">
          {unaffordable.toLocaleString()} upgrades never become affordable with this income, so
          they're left off the timeline. Add income for the resources they need.
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
        <ProgressMeters plan={plan} />
        <ResourceTiles plan={plan} income={income} />
      </div>
      <BuilderTimeline plan={plan} budgeted={budgeted} />
      {plan.rush && <RushCard rush={plan.rush} />}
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
