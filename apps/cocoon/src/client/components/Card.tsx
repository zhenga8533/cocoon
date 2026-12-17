import type { ReactNode } from "react";

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <h2 className="font-medium text-lg">{title}</h2>
      {children}
    </section>
  );
}

export const inputClass =
  "w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg placeholder:text-muted";

export const buttonClass =
  "shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 py-2 font-medium text-accent-fg hover:brightness-110 disabled:opacity-50";
