import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface TabItem<Value extends string> {
  value: Value;
  label: ReactNode;
}

/** A row of tabs; the selected tab's panel is `children`. */
export function Tabs<Value extends string>({
  value,
  onValueChange,
  tabs,
  label,
  children,
}: {
  value: Value;
  onValueChange: (value: Value) => void;
  tabs: readonly TabItem<Value>[];
  /** Names the tab list for screen readers. */
  label: string;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => onValueChange(next as Value)}
      className="flex flex-col gap-4"
    >
      <BaseTabs.List aria-label={label} className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <BaseTabs.Tab
            key={tab.value}
            value={tab.value}
            className={cn(
              "rounded-lg bg-surface-2 px-3 py-1.5 text-muted text-sm hover:text-fg",
              "data-active:bg-accent data-active:text-accent-fg",
            )}
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      <BaseTabs.Panel value={value}>{children}</BaseTabs.Panel>
    </BaseTabs.Root>
  );
}
