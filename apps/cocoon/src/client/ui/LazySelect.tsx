import { ChevronsUpDown } from "lucide-react";
import { lazy, Suspense } from "react";
import { cn } from "./cn";
import type { SelectProps } from "./Select";

/** The closed dropdown's look, shared by `Select` and what stands in for it while it loads. */
export const selectTriggerClass =
  "flex h-9 min-w-36 items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 pr-2 pl-3 text-fg text-sm hover:bg-surface-3 data-disabled:opacity-50 data-popup-open:bg-surface-3";

/** Loads the dropdown ahead of its first use. */
export const loadSelect = () => import("./Select");

const Select = lazy(() =>
  loadSelect().then(
    (m) => ({ default: m.Select<unknown> }),
    // The refresh notice says part of the app didn't load; the current choice still works.
    () => ({ default: ClosedSelect }),
  ),
);

/**
 * `Select` for the first page: its popup code is large, so it loads
 * after the page shows. Until then the current choice shows in a box of the same size.
 */
export function LazySelect<Value>(props: SelectProps<Value>) {
  const any = props as unknown as SelectProps<unknown>;
  return (
    <Suspense fallback={<ClosedSelect {...any} />}>
      <Select {...any} />
    </Suspense>
  );
}

export function ClosedSelect({ value, options, className }: SelectProps<unknown>) {
  const chosen = options.find((option) => option.value === value);
  return (
    <span className={cn(selectTriggerClass, className)}>
      {chosen?.short ?? chosen?.label}
      <ChevronsUpDown aria-hidden className="size-4 text-muted" />
    </span>
  );
}
