import { PlanError, planVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import {
  ChartGantt,
  Construction,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { type ReactNode, useDeferredValue, useMemo } from "react";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Disclosure } from "../ui/Disclosure";
import { Tabs } from "../ui/Tabs";
import { useMediaQuery, WIDE } from "../useMediaQuery";
import { type SavedVillage, useVillages } from "../villages";
import { BuilderTimeline } from "./BuilderTimeline";
import { PlanSettingsForm, settingsSummary } from "./PlanSettingsForm";
import { ProgressMeters } from "./ProgressMeters";
import { ResourceTiles } from "./ResourceTiles";
import { RushCard } from "./RushCard";
import { BUDGETED, type PlanSettings, toPlanOptions } from "./settings";
import { TimeTiles } from "./TimeTiles";
import { UpgradeTable } from "./UpgradeTable";
import type { PlanView } from "./views";

/** One shared empty value, so a village without settings doesn't look changed on every render. */
const NO_SETTINGS: PlanSettings = {};

interface Props {
  bundle: GameDataBundle;
  saved: SavedVillage;
  view: PlanView;
  onViewChange: (view: PlanView) => void;
}

export function Planner({ bundle, saved, view, onViewChange }: Props) {
  const updateSettings = useVillages((state) => state.updateSettings);
  const wide = useMediaQuery(WIDE);
  const settings = saved.settings ?? NO_SETTINGS;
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
  // The plan on screen is for settings a moment old while the new one is worked out.
  const stale = deferred !== settings;
  const budgeted = Boolean(settings.budgetOn);
  const income = budgeted
    ? Object.fromEntries(BUDGETED.map((r) => [r, settings.budget?.[r]?.perDay ?? 0]))
    : {};
  const unaffordable = plan.schedule.unscheduled.length;

  const form = (
    <PlanSettingsForm
      plan={plan}
      settings={settings}
      onChange={(changes) => updateSettings(saved.id, changes)}
    />
  );
  const tabs = [
    { value: "overview", label: <TabLabel icon={<LayoutDashboard />}>Overview</TabLabel> },
    { value: "timeline", label: <TabLabel icon={<ChartGantt />}>Timeline</TabLabel> },
    { value: "upgrades", label: <TabLabel icon={<ListChecks />}>Upgrades</TabLabel> },
    ...(plan.rush
      ? [{ value: "rush", label: <TabLabel icon={<Zap />}>Rush check</TabLabel> } as const]
      : []),
  ] as const;
  // A rush check link to a village that isn't rushed shows the overview.
  const shown: PlanView = view === "rush" && !plan.rush ? "overview" : view;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      {wide ? (
        <aside className="sticky top-20">
          {/* Scrolls inside its own border when it's taller than the window. */}
          <Card
            title="Plan settings"
            icon={<SlidersHorizontal />}
            className="max-h-[calc(100dvh-6rem)] overflow-y-auto"
          >
            {form}
          </Card>
        </aside>
      ) : (
        <Disclosure
          title="Plan settings"
          summary={settingsSummary(plan, settings)}
          icon={<SlidersHorizontal aria-hidden />}
        >
          {form}
        </Disclosure>
      )}

      <div
        aria-busy={stale}
        className={cn(
          "relative flex min-w-0 flex-col gap-6 *:transition-opacity",
          // Fade the plan, not the status pill over it.
          stale && "[&>:not([role=status])]:opacity-60 [&>:not([role=status])]:delay-150",
        )}
      >
        {stale && (
          <span
            role="status"
            className="-top-3 absolute right-0 z-10 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-muted text-xs shadow-card"
          >
            <LoaderCircle aria-hidden className="size-3.5 motion-safe:animate-spin" />
            Updating plan…
          </span>
        )}
        <TimeTiles plan={plan} />
        {unaffordable > 0 && (
          <p className="overflow-hidden rounded-2xl border border-line bg-surface/85 text-sm shadow-card">
            <span aria-hidden className="hazard block h-2" />
            <span className="flex items-start gap-2 p-4">
              <Construction aria-hidden className="mt-0.5 size-4 shrink-0 text-gold" />
              <span>
                {unaffordable.toLocaleString()} upgrades never become affordable with this income,
                so they're left off the timeline. Add income for the resources they need.
              </span>
            </span>
          </p>
        )}
        <Tabs
          label="Plan sections"
          variant="underline"
          value={shown}
          onValueChange={onViewChange}
          tabs={tabs}
        >
          {shown === "overview" && (
            <div className="grid items-start gap-6 motion-safe:animate-rise xl:grid-cols-[2fr_3fr]">
              <ProgressMeters plan={plan} />
              <ResourceTiles plan={plan} income={income} />
            </div>
          )}
          <div key={shown} className="flex flex-col gap-6 motion-safe:animate-rise">
            {shown === "timeline" && <BuilderTimeline plan={plan} budgeted={budgeted} />}
            {shown === "upgrades" && <UpgradeTable plan={plan} />}
            {shown === "rush" && plan.rush && <RushCard rush={plan.rush} />}
          </div>
        </Tabs>
        {plan.unknownIds.length > 0 && (
          <p className="text-muted text-sm">
            {plan.unknownIds.length} items in your export aren't in Cocoon's game data yet (newer
            than game {bundle.gameVersion ?? "data"}), so they're left out.
          </p>
        )}
      </div>
    </div>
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
