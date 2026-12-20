import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface TabItem<Value extends string> {
  value: Value;
  label: ReactNode;
}

const listClass = {
  /** Filters within a card. */
  pills: "flex flex-wrap gap-2",
  /** Sections of a page. */
  // Scrolls sideways on narrow screens without showing a scrollbar; the tabs' bottom borders
  // overlap the list's by a pixel, so nothing may scroll up and down.
  underline:
    "-mx-1 flex gap-1 overflow-x-auto overflow-y-hidden border-line border-b px-1 [scrollbar-width:none]",
};

const tabClass = {
  pills: cn(
    "rounded-lg bg-surface-2 px-3 py-1.5 text-muted text-sm hover:text-fg",
    "data-active:bg-accent data-active:text-accent-fg",
  ),
  underline: cn(
    "-mb-px flex shrink-0 items-center gap-2 border-transparent border-b-2 px-3 py-2.5 font-medium text-muted text-sm",
    "hover:text-fg data-active:border-accent data-active:text-fg [&_svg]:size-4",
    // Four tabs fit across a phone once their icons are left out.
    "max-sm:px-2.5 max-sm:[&_svg]:hidden",
  ),
};

/** A row of tabs; the selected tab's panel is `children`. */
export function Tabs<Value extends string>({
  value,
  onValueChange,
  tabs,
  label,
  variant = "pills",
  children,
}: {
  value: Value;
  onValueChange: (value: Value) => void;
  tabs: readonly TabItem<Value>[];
  /** Names the tab list for screen readers. */
  label: string;
  variant?: keyof typeof listClass;
  children: ReactNode;
}) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => onValueChange(next as Value)}
      className="flex flex-col gap-4"
    >
      <BaseTabs.List aria-label={label} className={listClass[variant]}>
        {tabs.map((tab) => (
          <BaseTabs.Tab key={tab.value} value={tab.value} className={tabClass[variant]}>
            {tab.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      <BaseTabs.Panel value={value} className="flex flex-col gap-6">
        {children}
      </BaseTabs.Panel>
    </BaseTabs.Root>
  );
}
