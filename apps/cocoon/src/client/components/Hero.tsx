import { CalendarClock, FlaskConical, Hammer, Star, Zap } from "lucide-react";
import type { ReactNode } from "react";

const FEATURES = [
  { icon: <CalendarClock />, label: "Builder timeline" },
  { icon: <FlaskConical />, label: "Lab and pets" },
  { icon: <Zap />, label: "Rush check" },
];

/** The home page's welcome for a first visit: what Cocoon does, and a picture of it. */
export function Hero() {
  return (
    <section className="grid items-center gap-10 py-4 lg:grid-cols-[1fr_minmax(0,30rem)]">
      <div className="flex flex-col gap-5">
        <span className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-surface/70 px-3 py-1 text-muted text-xs">
          <span
            aria-hidden
            className="size-2 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
          />
          Free, unofficial Clash of Clans planner
        </span>
        <h1 className="text-5xl text-game leading-[1.05] sm:text-6xl">
          Plan every upgrade.{" "}
          {/* Gradient text: the drop shadow is a filter, since a text shadow shows through. */}
          <span className="bg-linear-to-b from-gold-text to-gold-text-2 bg-clip-text text-transparent drop-shadow-[0_1.5px_0_light-dark(rgb(255_255_255/0.7),rgb(0_0_0/0.55))] [text-shadow:none]">
            Keep every builder busy.
          </span>
        </h1>
        <p className="max-w-prose text-lg text-muted">
          Paste your village and Cocoon schedules what's left: which upgrade each builder takes
          next, when the lab and Pet House finish, and how far you are from max.
        </p>
        <ul className="flex flex-wrap gap-2">
          {FEATURES.map((feature) => (
            <li
              key={feature.label}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface/85 px-3 py-1.5 font-medium text-sm shadow-card [&_svg]:size-4 [&_svg]:text-accent"
            >
              <span aria-hidden>{feature.icon}</span>
              {feature.label}
            </li>
          ))}
        </ul>
      </div>
      <Preview />
    </section>
  );
}

type Colour = "series-1" | "series-2" | "series-3" | "series-4";

/** A worker's row: bar colours and widths in percent. */
const row = (key: string, bars: string) => ({
  key,
  bars: bars.split(" ").map((bar, i) => {
    const [colour, width] = bar.split(":");
    return { key: `${key}-${i}`, colour: `series-${colour}` as Colour, width: Number(width) };
  }),
});

const ROWS = [
  row("b1", "2:34 1:18 1:22"),
  row("b2", "1:14 3:10 1:30 1:12"),
  row("b3", "2:48 1:20"),
  row("b4", "1:22 1:16 3:12 1:24"),
  row("lab", "4:26 4:18 4:30 4:14"),
];

const BAR: Record<Colour, string> = {
  "series-1": "bg-series-1",
  "series-2": "bg-series-2",
  "series-3": "bg-series-3",
  "series-4": "bg-series-4",
};

/** A made-up timeline and progress card: decoration, hidden from screen readers. */
function Preview() {
  return (
    <div aria-hidden className="relative hidden select-none sm:block">
      <div className="motion-safe:animate-float rotate-[-3deg] rounded-2xl border border-line bg-surface/90 p-4 shadow-card backdrop-blur-sm [--float-tilt:-3deg]">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-game text-lg">
            Builders <span className="text-muted">· TH 15</span>
          </span>
          <span className="rounded-md bg-accent/15 px-2 py-0.5 font-medium text-accent text-xs">
            1 builder free
          </span>
        </div>
        <div className="relative flex flex-col gap-2">
          <span className="absolute top-0 bottom-0 left-[3.25rem] w-0.5 rounded bg-accent shadow-[0_0_8px_var(--color-accent)]" />
          {ROWS.map(({ key, bars }) => (
            <div key={key} className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted [&_svg]:size-4">
                {key === "lab" ? <FlaskConical /> : <Hammer />}
              </span>
              <span className="flex h-5 flex-1 gap-0.5 pl-3">
                {bars.map((bar) => (
                  <span
                    key={bar.key}
                    className={`${BAR[bar.colour]} rounded-[4px] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]`}
                    style={{ width: `${bar.width}%` }}
                  />
                ))}
              </span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted [&_svg]:size-4">
              <Hammer />
            </span>
            <span className="ml-3 rounded-[4px] border border-accent/60 border-dashed px-2 py-0.5 font-medium text-accent text-xs">
              Free
            </span>
          </div>
        </div>
      </div>
      <div className="-bottom-8 -right-2 motion-safe:animate-float absolute w-52 rotate-[4deg] rounded-2xl border border-line bg-surface/95 p-3 shadow-card [--float-tilt:4deg] [animation-delay:-3s]">
        <Progress label="Heroes" share={0.82} />
        <Progress label="Pets" share={1} />
        <Progress label="Walls" share={0.47} />
      </div>
    </div>
  );
}

function Progress({ label, share }: { label: ReactNode; share: number }) {
  const maxed = share >= 1;
  return (
    <div className="flex items-center gap-2 py-1 text-xs">
      <span className="w-12 text-muted">{label}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-3">
        <span
          className={`block h-full rounded-full ${maxed ? "bg-gold" : "bg-accent"}`}
          style={{ width: `${share * 100}%` }}
        />
      </span>
      {maxed ? (
        <span className="inline-flex items-center gap-0.5 rounded bg-gold px-1 font-display text-[10px] text-gold-fg uppercase">
          <Star className="size-2.5 fill-current" />
          Max
        </span>
      ) : (
        <span className="w-8 text-right tabular-nums">{Math.round(share * 100)}%</span>
      )}
    </div>
  );
}
