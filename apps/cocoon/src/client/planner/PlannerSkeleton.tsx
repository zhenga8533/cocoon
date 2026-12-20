import { Loader } from "../components/Loader";
import { Skeleton } from "../ui/Skeleton";

const panel = "rounded-2xl border border-line bg-surface/85 p-5 shadow-card";

/** The planner's layout in outline, while the game data loads. */
export function PlannerSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className={`${panel} hidden flex-col gap-4 lg:flex`}>
        <Skeleton className="h-6 w-36" />
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
            <div key={i} className={`${panel} flex flex-col gap-3 p-4`}>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
        <div className={panel}>
          <Loader label="Loading the game data…" className="py-10" />
        </div>
      </div>
    </div>
  );
}
