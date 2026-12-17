import { parseVillageExport, summarizeVillageExport } from "@cocoon/core";
import { useId, useMemo, useState } from "react";
import { useVillages } from "../villages";
import { buttonClass, Card, inputClass } from "./Card";

export function VillageImport({ onDone }: { onDone?: () => void }) {
  const textareaId = useId();
  const save = useVillages((state) => state.save);
  const [text, setText] = useState("");
  const result = useMemo(() => (text.trim() ? parseVillageExport(text) : null), [text]);
  const summary = result?.ok ? summarizeVillageExport(result.value) : null;

  return (
    <Card title="Import your village">
      <label className="text-muted text-sm" htmlFor={textareaId}>
        The API doesn't include building levels. In game, copy your village data from Settings and
        paste it here. It stays in your browser.
      </label>
      <textarea
        id={textareaId}
        className={`${inputClass} h-32 resize-y font-mono text-xs`}
        placeholder='{"tag":"#2PP","buildings":[…]}'
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
      />
      {result && !result.ok && <p className="text-danger text-sm">{result.error}</p>}
      {summary && result?.ok && (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <Stat label="Buildings" value={summary.buildings} />
            <Stat label="Traps" value={summary.traps} />
            <Stat label="Upgrading" value={summary.upgradesInProgress} />
          </dl>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              save(result.value);
              setText("");
              onDone?.();
            }}
          >
            Save and plan
          </button>
        </>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface-2 px-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-lg">{value.toLocaleString()}</dd>
    </div>
  );
}
