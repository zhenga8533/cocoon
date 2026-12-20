import { Fragment, type ReactNode, useState } from "react";

const NAMES = 12;

export interface NameListItem {
  key: string;
  name: ReactNode;
}

/**
 * A line of names after a label, like "Attacks left: …". A long list shows its count and the
 * first dozen names until asked for in full.
 */
export function NameList({
  label,
  items,
  count = items.length,
}: {
  label: string;
  items: readonly NameListItem[];
  /** The number shown with a long list; how many names there are, unless it counts something else. */
  count?: number;
}) {
  const [all, setAll] = useState(false);
  const long = items.length > NAMES;
  const shown = all ? items : items.slice(0, NAMES);
  const hidden = items.length - shown.length;
  return (
    <p className="text-sm">
      <span className="text-muted">{long ? `${label} (${count}): ` : `${label}: `}</span>
      {shown.map((item, i) => (
        <Fragment key={item.key}>
          {i > 0 && ", "}
          {item.name}
        </Fragment>
      ))}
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
