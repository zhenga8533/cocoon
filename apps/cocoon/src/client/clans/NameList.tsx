import { useState } from "react";

const NAMES = 12;

/**
 * A line of names after a label, like "Attacks left: …". A long list shows its count and the
 * first dozen names until asked for in full.
 */
export function NameList({
  label,
  names,
  count = names.length,
}: {
  label: string;
  names: readonly string[];
  /** The number shown with a long list; how many names there are, unless it counts something else. */
  count?: number;
}) {
  const [all, setAll] = useState(false);
  const long = names.length > NAMES;
  const shown = all ? names : names.slice(0, NAMES);
  const hidden = names.length - shown.length;
  return (
    <p className="text-sm">
      <span className="text-muted">{long ? `${label} (${count}): ` : `${label}: `}</span>
      {shown.join(", ")}
      {long && (
        <>
          {hidden > 0 ? " " : " · "}
          <button
            type="button"
            className="text-accent hover:underline"
            onClick={() => setAll(!all)}
          >
            {hidden > 0 ? `and ${hidden} more` : "show fewer"}
          </button>
        </>
      )}
    </p>
  );
}
