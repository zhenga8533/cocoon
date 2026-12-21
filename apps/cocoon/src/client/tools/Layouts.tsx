import {
  decodeLayout,
  encodeLayout,
  generateLayout,
  LAYOUT_SIZE,
  type Layout,
  layoutPieces,
  tidyLayout,
} from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy, LayoutGrid, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { newSeed, type SavedLayout, useLayouts } from "../layouts";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { LayoutEditor } from "./LayoutEditor";
import { TownHallSelect } from "./TownHallSelect";

const TOWN_HALL = "town-hall";

/** A fresh layout: the Town Hall in the middle of the map. */
function newLayout(bundle: GameDataBundle, townHall: number): Layout {
  const hall = bundle.items.find((i) => i.key === TOWN_HALL && i.village === "home");
  const size = hall?.size ?? 4;
  const middle = Math.floor((LAYOUT_SIZE - size) / 2);
  return {
    townHall,
    placements: hall ? [{ id: hall.id, x: middle, y: middle }] : [],
  };
}

/**
 * Base layouts: the saved ones, one open in the editor, or one opened from a shared link. The
 * open layout lives in the URL by id; a shared one by its code.
 */
export function Layouts({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
  layoutId,
  share,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  layoutId: string | undefined;
  share: string | undefined;
}) {
  const saved = useLayouts((state) => (layoutId ? state.layouts[layoutId] : undefined));
  if (share) return <SharedLayout bundle={bundle} code={share} maxTownHall={maxTownHall} />;
  if (saved) return <SavedLayoutEditor bundle={bundle} saved={saved} maxTownHall={maxTownHall} />;
  return (
    <LayoutList
      bundle={bundle}
      townHall={townHall}
      maxTownHall={maxTownHall}
      onTownHallChange={onTownHallChange}
      missing={layoutId !== undefined}
    />
  );
}

function LayoutList({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
  missing,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  missing: boolean;
}) {
  const navigate = useNavigate({ from: "/tools" });
  const layouts = useLayouts((state) => state.layouts);
  const create = useLayouts((state) => state.create);
  const remove = useLayouts((state) => state.remove);
  const list = Object.values(layouts).toSorted((a, b) => b.updatedAt - a.updatedAt);

  const start = () => {
    const id = create(`Town Hall ${townHall} layout`, newLayout(bundle, townHall));
    navigate({ search: (prev) => ({ ...prev, layout: id }) });
  };
  const generate = () => {
    const layout = generateLayout(bundle, townHall, { seed: newSeed() });
    const id = create(`Town Hall ${townHall} base`, layout);
    navigate({ search: (prev) => ({ ...prev, layout: id }) });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card
        title="New layout"
        icon={<Plus />}
        description="Draw a base on the village map, or start from a generated one."
      >
        <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={start}>
            <Plus aria-hidden />
            Start a layout
          </Button>
          <Button variant="secondary" onClick={generate}>
            <Sparkles aria-hidden />
            Generate a base
          </Button>
        </div>
        <p className="text-muted text-xs">
          A generated base puts the Town Hall in the middle of walled compartments, spreads the
          defenses so each building is covered, and keeps support buildings outside. It's a starting
          point to adjust, not a tested war base.
        </p>
      </Card>
      <Card
        title="Your layouts"
        icon={<LayoutGrid />}
        description="Kept in this browser. Share one with its link."
      >
        {missing && <p className="text-danger text-sm">That layout isn't saved in this browser.</p>}
        {list.length === 0 ? (
          <p className="text-muted text-sm">None yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {list.map((layout) => (
              <li key={layout.id} className="flex items-center gap-3 py-2">
                <Link
                  from="/tools"
                  search={(prev) => ({ ...prev, layout: layout.id })}
                  className="flex min-w-0 flex-1 flex-col hover:text-accent"
                >
                  <span className="truncate font-medium">{layout.name || "Untitled"}</span>
                  <span className="text-muted text-xs">
                    Town Hall {layout.townHall} · {layout.placements.length} placed · changed{" "}
                    {new Date(layout.updatedAt).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    })}
                  </span>
                </Link>
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Delete ${layout.name}`}>
                      <Trash2 aria-hidden />
                    </Button>
                  }
                  title={`Delete ${layout.name || "this layout"}?`}
                  description="It's only kept in this browser, so it can't be brought back."
                  confirmLabel="Delete"
                  onConfirm={() => remove(layout.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SavedLayoutEditor({
  bundle,
  saved,
  maxTownHall,
}: {
  bundle: GameDataBundle;
  saved: SavedLayout;
  maxTownHall: number;
}) {
  const update = useLayouts((state) => state.update);
  return (
    <div className="flex flex-col gap-4">
      <EditorBar
        name={saved.name}
        onNameChange={(name) => update(saved.id, { name })}
        townHall={saved.townHall}
        maxTownHall={maxTownHall}
        onTownHallChange={(townHall) => update(saved.id, { townHall })}
        layout={saved}
      />
      <LayoutEditor
        bundle={bundle}
        layout={saved}
        onChange={(layout) => update(saved.id, { placements: layout.placements })}
      />
    </div>
  );
}

/** A layout from a link: editable here, kept once saved. */
function SharedLayout({
  bundle,
  code,
  maxTownHall,
}: {
  bundle: GameDataBundle;
  code: string;
  maxTownHall: number;
}) {
  const navigate = useNavigate({ from: "/tools" });
  const create = useLayouts((state) => state.create);
  const decoded = useMemo(() => {
    const layout = decodeLayout(code);
    if (!layout) return null;
    const townHall = Math.min(layout.townHall, maxTownHall);
    return tidyLayout({ ...layout, townHall }, layoutPieces(bundle, townHall));
  }, [bundle, code, maxTownHall]);
  const [layout, setLayout] = useState(decoded);
  const [name, setName] = useState("Shared layout");

  if (!layout) {
    return (
      <Card title="Shared layout" icon={<LayoutGrid />}>
        <p className="text-danger text-sm">This link's layout can't be read.</p>
        <BackToList />
      </Card>
    );
  }
  const save = () => {
    const id = create(name, layout);
    navigate({ search: (prev) => ({ ...prev, share: undefined, layout: id }) });
  };
  return (
    <div className="flex flex-col gap-4">
      <EditorBar
        name={name}
        onNameChange={setName}
        townHall={layout.townHall}
        maxTownHall={maxTownHall}
        onTownHallChange={(townHall) => setLayout({ ...layout, townHall })}
        layout={layout}
        extra={
          <Button onClick={save}>
            <Save aria-hidden />
            Save a copy
          </Button>
        }
      />
      <LayoutEditor bundle={bundle} layout={layout} onChange={setLayout} />
    </div>
  );
}

function BackToList() {
  return (
    <Link
      from="/tools"
      search={(prev) => ({ ...prev, layout: undefined, share: undefined })}
      className="inline-flex items-center gap-1.5 text-accent text-sm hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      All layouts
    </Link>
  );
}

function EditorBar({
  name,
  onNameChange,
  townHall,
  maxTownHall,
  onTownHallChange,
  layout,
  extra,
}: {
  name: string;
  onNameChange: (name: string) => void;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  layout: Layout;
  extra?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    const url = new URL("/tools", window.location.origin);
    url.searchParams.set("view", "layouts");
    url.searchParams.set("share", encodeLayout(layout));
    await navigator.clipboard?.writeText(url.toString());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="flex flex-col gap-3">
      <BackToList />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="Name" stacked className="min-w-48 flex-1">
          <Input value={name} maxLength={80} onValueChange={(value) => onNameChange(value)} />
        </Field>
        <div className="min-w-52">
          <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        </div>
        <div className="flex flex-wrap gap-2">
          {extra}
          <Button variant="secondary" onClick={copyLink}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
      </div>
    </div>
  );
}
