import { Skeleton } from "../ui/Skeleton";

/** The shape of a profile, shown while the player is fetched. */
export function PlayerSkeleton() {
  return (
    <section
      aria-label="Loading the player"
      aria-busy
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface/85 p-5 shadow-card"
    >
      <div className="flex items-center gap-4">
        <Skeleton className="size-20 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-9 w-48 max-w-full rounded-lg" />
          <Skeleton className="h-4 w-64 max-w-full rounded" />
          <Skeleton className="h-6 w-40 max-w-full rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {["a", "b", "c", "d", "e", "f", "g", "h"].map((key) => (
          <Skeleton key={key} className="h-16 rounded-xl" />
        ))}
      </div>
    </section>
  );
}
