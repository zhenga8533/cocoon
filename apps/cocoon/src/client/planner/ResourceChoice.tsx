import type { Resource } from "@cocoon/game-data";
import { resourcesOr } from "../format";
import { ResourceIcon } from "./ResourceIcon";

/** Resources any one of which pays, with their icons: "Gold or elixir". */
export function ResourceChoice({ resources }: { resources: readonly Resource[] }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {resources.map((resource) => (
        <ResourceIcon key={resource} resource={resource} />
      ))}
      {resourcesOr(resources).replace(/^./, (c) => c.toUpperCase())}
    </span>
  );
}
