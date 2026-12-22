import { X } from "lucide-react";
import { useUnsaved } from "../deviceStorage";
import { Button } from "../ui/Button";

/** Says when changes couldn't be saved in this browser, as they'd be gone after a reload. */
export function UnsavedNotice() {
  const shown = useUnsaved((state) => state.keys.length > 0 && !state.dismissed);
  return (
    // Takes no room of its own in the page's column while there's nothing to say.
    <div role="alert" className="empty:hidden">
      {shown && (
        <div className="flex items-start gap-2 rounded-2xl border border-danger bg-surface py-2 pr-2 pl-4">
          <p className="mr-auto py-1.5 text-sm">
            Your last change couldn't be saved on this device: the browser's storage is full or
            turned off. It will be gone when you close or reload Cocoon.
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Dismiss"
            onClick={() => useUnsaved.setState({ dismissed: true })}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
