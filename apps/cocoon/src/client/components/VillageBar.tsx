import { useId } from "react";
import { type SavedVillage, useVillages } from "../villages";

export function VillageBar({ current, onAdd }: { current: SavedVillage; onAdd: () => void }) {
  const selectId = useId();
  const villages = useVillages((state) => state.villages);
  const select = useVillages((state) => state.select);
  const remove = useVillages((state) => state.remove);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor={selectId} className="text-muted text-sm">
        Village
      </label>
      <select
        id={selectId}
        className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
        value={current.id}
        onChange={(e) => select(e.target.value)}
      >
        {Object.values(villages).map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </select>
      <button type="button" className="text-muted text-sm underline hover:text-fg" onClick={onAdd}>
        Add a village
      </button>
      <button
        type="button"
        className="text-muted text-sm underline hover:text-danger"
        onClick={() => {
          if (confirm(`Remove ${current.label} and its plan settings?`)) remove(current.id);
        }}
      >
        Remove
      </button>
      <span className="ml-auto text-muted text-xs">
        Saved {new Date(current.savedAt).toLocaleDateString()}
      </span>
    </div>
  );
}
