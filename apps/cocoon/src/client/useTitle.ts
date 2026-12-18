import { useEffect } from "react";

/** Sets the browser tab title for the current page. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Cocoon` : "Cocoon · Clash of Clans planner";
  }, [title]);
}
