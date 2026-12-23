import type { ReactNode } from "react";

/** The name under a small picture tile, wrapped so that it can be read in full. */
export function TileName({ children }: { children: ReactNode }) {
  return (
    <span className="w-full break-words text-center text-[11px] text-muted leading-tight tracking-tight">
      {children}
    </span>
  );
}
