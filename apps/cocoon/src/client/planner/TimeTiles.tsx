import { BUILDER_CATEGORIES, formatDuration, type Plan, sumTotals } from "@cocoon/core";
import { Castle, FlaskConical, Hammer, PawPrint } from "lucide-react";
import type { ReactNode } from "react";
import { GameIcon } from "../components/GameIcon";
import { type Tone, toneText } from "../ui/Card";
import { cn } from "../ui/cn";
import { monthAt } from "./timeAxis";
import { VILLAGE_WORDS } from "./village";

const tileTint: Record<Tone, string> = {
  accent: "from-accent/14",
  gold: "from-gold/16",
  elixir: "from-elixir/14",
  sky: "from-sky/14",
  danger: "from-danger/14",
};

export function Tile({
  label,
  value,
  detail,
  icon,
  tone = "accent",
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col gap-1 overflow-hidden rounded-2xl border border-line bg-surface/85 bg-linear-to-br to-transparent p-4 shadow-card backdrop-blur-sm",
        tileTint[tone],
      )}
    >
      {icon && (
        // A big faded copy of the icon in the corner, for a bit of character.
        <span
          aria-hidden
          className={cn(
            "-right-4 -bottom-5 absolute opacity-10 [&_svg]:size-18",
            // Real art goes in the label row instead.
            "has-[img]:hidden",
            toneText[tone],
          )}
        >
          {icon}
        </span>
      )}
      <span className="flex items-center gap-1.5 font-medium text-muted text-sm [&_img]:size-7 [&_svg]:size-4 [&_svg]:shrink-0">
        {icon && <span className={toneText[tone]}>{icon}</span>}
        {label}
      </span>
      <span className="relative text-3xl text-game tabular-nums">{value}</span>
      {detail && <span className="relative max-w-[85%] text-muted text-xs">{detail}</span>}
    </div>
  );
}

/** The highest level the village has of an item, to show its art as the player knows it. */
const levelOf = (plan: Plan, key: string) =>
  Math.max(1, ...(plan.items.find((p) => p.item.key === key)?.copies.map((c) => c.level) ?? []));

const done = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "Done");

/** " · by Mar 2027" after a tile's detail, when there is time left. */
const by = (now: Date, seconds: number) => (seconds > 0 ? ` · by ${monthAt(now, seconds)}` : "");

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

function townHallDetail(plan: Plan, now: Date) {
  const { hall } = VILLAGE_WORDS[plan.village];
  const last = plan.townHalls.at(-1);
  if (!last) return `Planning to max this level`;
  if (last.endSeconds === undefined) return `${hall} ${last.level} can't be afforded yet`;
  return `${hall} ${last.level} in ${formatDuration(last.endSeconds)}${by(now, last.endSeconds)}`;
}

export function TimeTiles({ plan }: { plan: Plan }) {
  const now = new Date();
  const builder = sumTotals(plan, BUILDER_CATEGORIES);
  const { pools } = plan.schedule;
  const words = VILLAGE_WORDS[plan.village];
  // The Builder Base has no pets.
  const pets = plan.village === "home";
  return (
    <section
      aria-label="Time to max"
      className={cn(
        "grid grid-cols-2 gap-4",
        pets ? "md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3",
      )}
    >
      <Tile
        label={words.hall}
        tone="gold"
        icon={
          <GameIcon
            artKey={words.hallArt}
            level={plan.targetTownHall}
            fallback={<Castle aria-hidden />}
          />
        }
        value={
          plan.targetTownHall > plan.townHallLevel
            ? `${plan.townHallLevel} → ${plan.targetTownHall}`
            : plan.townHallLevel
        }
        detail={townHallDetail(plan, now)}
      />
      <Tile
        label="Builders done"
        tone="accent"
        icon={
          <GameIcon
            artKey={words.builderArt}
            level={levelOf(plan, words.builderArt)}
            fallback={<Hammer aria-hidden />}
          />
        }
        value={done(pools.builder.makespanSeconds)}
        detail={`${plural(plan.builders, "builder", "builders")} · ${plural(builder.upgrades, "upgrade", "upgrades")}${by(now, pools.builder.makespanSeconds)}`}
      />
      <Tile
        label={pets ? "Lab done" : "Star Lab done"}
        tone="elixir"
        icon={
          <GameIcon
            artKey={words.labArt}
            level={levelOf(plan, words.labArt)}
            fallback={<FlaskConical aria-hidden />}
          />
        }
        value={done(pools.lab.makespanSeconds)}
        detail={`${plural(plan.categories.research.upgrades, "research level", "research levels")}${by(now, pools.lab.makespanSeconds)}`}
      />
      {pets && (
        <Tile
          label="Pets done"
          tone="sky"
          icon={
            <GameIcon
              artKey="pet-house"
              level={levelOf(plan, "pet-house")}
              fallback={<PawPrint aria-hidden />}
            />
          }
          value={done(pools.petHouse.makespanSeconds)}
          detail={`${plural(plan.categories.pets.upgrades, "pet level", "pet levels")}${by(now, pools.petHouse.makespanSeconds)}`}
        />
      )}
    </section>
  );
}
