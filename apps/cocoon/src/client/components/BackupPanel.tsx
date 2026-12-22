import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import {
  applyRestore,
  type Backup,
  createBackup,
  kept,
  parseBackup,
  planRestore,
  type Restore,
  type RestoreCount,
} from "../backup";
import { Button } from "../ui/Button";

const MAX_BYTES = 50_000_000;

/** Saves everything to a file, and brings such a file back after showing what it would change. */
export default function BackupPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [restore, setRestore] = useState<{ backup: Backup; plan: Restore } | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  const read = async (file: File) => {
    setNote(null);
    setRestore(null);
    if (file.size > MAX_BYTES) {
      setNote({ text: "This file isn't a Cocoon backup.", error: true });
      return;
    }
    const parsed = parseBackup(await file.text());
    if ("error" in parsed) setNote({ text: parsed.error, error: true });
    else {
      setRestore({ backup: parsed.backup, plan: planRestore(kept(), parsed.backup) });
    }
  };
  const changes =
    restore &&
    [restore.plan.villages, restore.plan.layouts, restore.plan.goals].some(
      (c) => c.added + c.updated > 0,
    );

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted">
        The file holds your villages and their plan settings, layouts and equipment ore goals.
        Restoring adds to what's here: nothing is deleted, and the newer copy of anything stays.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            setNote(
              (await saveFile(JSON.stringify(createBackup(kept()))))
                ? { text: "Backup saved." }
                : null,
            );
          }}
        >
          <Download aria-hidden />
          Save a backup
        </Button>
        <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>
          <Upload aria-hidden />
          Restore from a file
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            // So choosing the same file again counts as a change.
            e.target.value = "";
            if (file) void read(file);
          }}
        />
      </div>
      {note && (
        <p role="status" className={note.error ? "text-danger" : "text-muted"}>
          {note.text}
        </p>
      )}
      {restore && (
        <section
          aria-label="Restore"
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2/60 p-3"
        >
          <p className="font-medium">
            Backup from {new Date(restore.backup.savedAt).toLocaleDateString()}
          </p>
          <ul className="flex flex-col gap-1">
            <li>Villages: {describe(restore.plan.villages)}</li>
            <li>Layouts: {describe(restore.plan.layouts)}</li>
            <li>Ore goals: {describe(restore.plan.goals)}</li>
          </ul>
          <div className="flex gap-2">
            {changes && (
              <Button
                size="sm"
                onClick={() => {
                  // Worked out again: a sync may have changed something since.
                  applyRestore(planRestore(kept(), restore.backup));
                  setRestore(null);
                  setNote({ text: "Restored." });
                }}
              >
                Restore
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setRestore(null)}>
              {changes ? "Cancel" : "Close"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

const describe = ({ added, updated, same }: RestoreCount) =>
  [added && `${added} to add`, updated && `${updated} to update`, same && `${same} already here`]
    .filter(Boolean)
    .join(", ") || "none";

/** Saves the text as a file; from an app on a phone's home screen, through the share sheet. */
async function saveFile(text: string): Promise<boolean> {
  const name = `cocoon-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([text], name, { type: "application/json" });
  const phoneApp = window.matchMedia("(display-mode: standalone) and (pointer: coarse)").matches;
  if (phoneApp && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (err) {
      // Closed without choosing where to save it.
      if (err instanceof DOMException && err.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
