import type { ReactNode } from "react";

export interface Stat {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/** A row of figures, each a label over a big number with an optional note. */
export function StatGrid({ stats }: { stats: readonly Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {stats.map(({ label, value, note }) => (
        <div key={label} className="flex flex-col rounded-xl bg-surface-2/80 px-3 py-2">
          <dt className="text-muted text-xs">{label}</dt>
          <dd className="font-display text-2xl tabular-nums">{value}</dd>
          {note && <dd className="text-muted text-xs">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
