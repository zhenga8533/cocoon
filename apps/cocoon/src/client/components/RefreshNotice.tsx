import { RotateCw, X } from "lucide-react";
import { type RefreshReason, useRefreshNotice } from "../appUpdate";
import { Button } from "../ui/Button";

const MESSAGE: Record<RefreshReason, string> = {
  "new-version": "A new version of Cocoon is available.",
  "load-failed": "Part of Cocoon couldn't load.",
};

/**
 * Offers a refresh when the open page is out of date (see appUpdate.ts): a small card in the
 * corner, above the tab bar on phones and under any dialog.
 */
export function RefreshNotice({ onRefresh = () => window.location.reload() }) {
  const reason = useRefreshNotice((state) => state.reason);
  return (
    // Always on the page, as screen readers announce only what changes inside a live region.
    <div
      role="status"
      className="fixed right-4 bottom-4 z-30 max-sm:inset-x-3 max-sm:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]"
    >
      {reason && (
        <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface py-2 pr-2 pl-4 shadow-card motion-safe:animate-rise">
          <p className="mr-auto text-sm">{MESSAGE[reason]}</p>
          <Button size="sm" onClick={onRefresh}>
            <RotateCw aria-hidden />
            Refresh
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Dismiss"
            onClick={() => useRefreshNotice.setState({ reason: null })}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
