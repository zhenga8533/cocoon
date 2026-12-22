import { parseVillageExport, summarizeVillageExport } from "@cocoon/core";
import { ClipboardPaste } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { controlClass } from "../ui/Input";
import { LazySelect, loadSelect } from "../ui/LazySelect";
import { isUntagged, useVillages } from "../villages";

const NEW = "new";

export function VillageImport({ onSaved }: { onSaved?: (id: string) => void }) {
  const save = useVillages((state) => state.save);
  const villages = useVillages((state) => state.villages);
  const [text, setText] = useState("");
  /** For an export without a tag: the saved village it updates, or a new one. */
  const [replaceId, setReplaceId] = useState(NEW);
  // Once this shows, not when a dropdown first does: the sample card beside it waits for the game
  // data, and would then wait again.
  useEffect(() => void loadSelect().catch(() => {}), []);
  const result = useMemo(() => (text.trim() ? parseVillageExport(text) : null), [text]);
  const untagged = Object.values(villages).filter((v) => isUntagged(v.id));
  const summary = result?.ok ? summarizeVillageExport(result.value) : null;

  return (
    <Card
      title="Import your village"
      icon={<ClipboardPaste />}
      tone="accent"
      description="The API doesn't include building levels. In game, copy your village data from Settings and paste it here. It stays in your browser; only your tag is used, to look up your player name."
    >
      <Field label="Village data" stacked>
        <textarea
          className={cn(controlClass, "h-32 w-full resize-y py-2 font-mono text-xs")}
          aria-label="Village data"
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
          {!result.value.tag && untagged.length > 0 && (
            <Field
              label="Save as"
              description="This export has no player tag, so Cocoon can't tell which village it is."
              stacked
            >
              <LazySelect
                value={replaceId}
                onValueChange={setReplaceId}
                options={[
                  { value: NEW, label: "A new village" },
                  ...untagged.map((v) => ({ value: v.id, label: `Update ${v.label}` })),
                ]}
              />
            </Field>
          )}
          <Button
            className="self-start"
            onClick={() => {
              const id = save(result.value, undefined, replaceId === NEW ? undefined : replaceId);
              setReplaceId(NEW);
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
