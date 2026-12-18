import { parseVillageExport, summarizeVillageExport } from "@cocoon/core";
import { ClipboardPaste } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { controlClass } from "../ui/Input";
import { useVillages } from "../villages";

export function VillageImport({ onSaved }: { onSaved?: (id: string) => void }) {
  const save = useVillages((state) => state.save);
  const [text, setText] = useState("");
  const result = useMemo(() => (text.trim() ? parseVillageExport(text) : null), [text]);
  const summary = result?.ok ? summarizeVillageExport(result.value) : null;

  return (
    <Card
      title="Import your village"
      icon={<ClipboardPaste />}
      tone="accent"
      description="The API doesn't include building levels. In game, copy your village data from Settings and paste it here. It stays in your browser."
    >
      <Field label="Village data" stacked>
        <textarea
          className={cn(controlClass, "h-32 w-full resize-y py-2 font-mono text-xs")}
          placeholder='{"tag":"#2PP","buildings":[…]}'
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          aria-invalid={result ? !result.ok : undefined}
        />
      </Field>
      {result && !result.ok && <p className="text-danger text-sm">{result.error}</p>}
      {summary && result?.ok && (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <Stat label="Buildings" value={summary.buildings} />
            <Stat label="Traps" value={summary.traps} />
            <Stat label="Upgrading" value={summary.upgradesInProgress} />
          </dl>
          <Button
            className="self-start"
            onClick={() => {
              const id = save(result.value);
              setText("");
              onSaved?.(id);
            }}
          >
            Save and plan
          </Button>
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
