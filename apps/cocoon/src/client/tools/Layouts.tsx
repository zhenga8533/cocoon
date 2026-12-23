import {
  decodeLayout,
  encodeLayout,
  generateLayout,
  hallLevelOf,
  isHall,
  LAYOUT_SIZE,
  type Layout,
  layoutVillage,
  readGameLayoutLink,
  tidyLayout,
} from "@cocoon/core";
import type { GameDataBundle, Village } from "@cocoon/game-data";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  LayoutGrid,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { hallName, maxHallLevel, newSeed, type SavedLayout, useLayouts } from "../layouts";
import { Button, buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { useVillageLabel } from "../villageNames";
import { type SavedVillage, useVillages } from "../villages";
import { LayoutEditor } from "./LayoutEditor";
import { TownHallSelect } from "./TownHallSelect";
import { VILLAGE_OPTIONS } from "./villages";

/** A fresh layout: the hall in the middle of the map. */
function newLayout(bundle: GameDataBundle, townHall: number, village: Village): Layout {
  const hall = bundle.items.find((i) => i.village === village && isHall(i));
  const size = hall?.size ?? 4;
  const middle = Math.floor((LAYOUT_SIZE - size) / 2);
  return {
    townHall,
    ...(village === "builderBase" ? { village } : {}),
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
  village,
  onVillageChange,
  saved: picked,
  layoutId,
  share,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  village: Village;
  onVillageChange: (village: Village) => void;
  /** The picked saved village, for its Builder Hall. */
  saved: SavedVillage | undefined;
  layoutId: string | undefined;
  share: string | undefined;
}) {
  const saved = useLayouts((state) => (layoutId ? state.layouts[layoutId] : undefined));
  if (share) return <SharedLayout bundle={bundle} code={share} maxTownHall={maxTownHall} />;
  if (saved) return <SavedLayoutEditor bundle={bundle} saved={saved} />;
  return (
    <LayoutList
      key={picked?.id}
      bundle={bundle}
      village={village}
      onVillageChange={onVillageChange}
      saved={picked}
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
  village,
  onVillageChange,
  saved,
  missing,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  village: Village;
  onVillageChange: (village: Village) => void;
  saved: SavedVillage | undefined;
  missing: boolean;
}) {
  const navigate = useNavigate({ from: "/tools" });
  const layouts = useLayouts((state) => state.layouts);
  const create = useLayouts((state) => state.create);
  const remove = useLayouts((state) => state.remove);
  const villages = useVillages((state) => state.villages);
  const labelOf = useVillageLabel();
  // The picked village's first, then by last change.
  const list = Object.values(layouts).toSorted(
    (a, b) =>
      (saved ? Number(b.villageId === saved.id) - Number(a.villageId === saved.id) : 0) ||
      b.updatedAt - a.updatedAt,
  );
  const maxBuilderHall = maxHallLevel(bundle, "builderBase");
  const [chosenBuilderHall, setBuilderHall] = useState<number | null>(null);
  const builderHall =
    chosenBuilderHall ??
    ((saved && hallLevelOf(bundle, saved.village, "builderBase")) || maxBuilderHall);
  const level = village === "home" ? townHall : Math.min(builderHall, maxBuilderHall);
  const hall = hallName(village);

  const start = () => {
    const id = create(`${hall} ${level} layout`, newLayout(bundle, level, village), saved?.id);
    navigate({ search: (prev) => ({ ...prev, layout: id }) });
  };
  const generate = () => {
    const layout = generateLayout(bundle, level, { seed: newSeed(), village });
    const id = create(`${hall} ${level} base`, layout, saved?.id);
    navigate({ search: (prev) => ({ ...prev, layout: id }) });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card
        title="New layout"
        info={
          <>
            A generated base puts the hall in the middle of walled compartments, spreads the
            defenses so each building is covered, and keeps support buildings outside. From Builder
            Hall 6, the Builder Base gets a base for each stage.
          </>
        }
        icon={<Plus />}
        description="Draw a base on the village map, or start from a generated one."
      >
        <Field label="Village">
          <Select value={village} onValueChange={onVillageChange} options={VILLAGE_OPTIONS} />
        </Field>
        {village === "home" ? (
          <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        ) : (
          <TownHallSelect
            label="Builder Hall"
            value={level}
            max={maxBuilderHall}
            onValueChange={setBuilderHall}
          />
        )}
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
          A generated base is a starting point to adjust, not a tested one.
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
            {list.map((layout) => {
              const forVillage = layout.villageId && villages[layout.villageId];
              return (
                <li key={layout.id} className="flex items-center gap-3 py-2">
                  <Link
                    from="/tools"
                    search={(prev) => ({ ...prev, layout: layout.id })}
                    className="flex min-w-0 flex-1 flex-col hover:text-accent"
                  >
                    <span className="truncate font-medium">{layout.name || "Untitled"}</span>
                    <span className="text-muted text-xs">
                      {forVillage && <>{labelOf(forVillage)} · </>}
                      {hallName(layoutVillage(layout))} {layout.townHall} ·{" "}
                      {layout.placements.length} placed · changed{" "}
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
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SavedLayoutEditor({ bundle, saved }: { bundle: GameDataBundle; saved: SavedLayout }) {
  const update = useLayouts((state) => state.update);
  return (
    <div className="flex flex-col gap-4">
      <EditorBar
        name={saved.name}
        onNameChange={(name) => update(saved.id, { name })}
        townHall={saved.townHall}
        maxTownHall={maxHallLevel(bundle, layoutVillage(saved))}
        onTownHallChange={(townHall) => update(saved.id, { townHall })}
        layout={saved}
      />
      <ForVillage saved={saved} />
      <GameLink saved={saved} />
      <LayoutEditor
        key={saved.id}
        bundle={bundle}
        layout={saved}
        onChange={(layout) => update(saved.id, { placements: layout.placements })}
      />
    </div>
  );
}

/** Which saved village a layout is for, so it's listed on that village's page. */
function ForVillage({ saved }: { saved: SavedLayout }) {
  const villages = Object.values(useVillages((state) => state.villages));
  const setVillage = useLayouts((state) => state.setVillage);
  const labelOf = useVillageLabel();
  if (villages.length === 0) return null;
  const known = villages.some((v) => v.id === saved.villageId);
  return (
    <Field label="Made for" className="justify-start">
      <Select
        value={known ? (saved.villageId ?? "") : ""}
        onValueChange={(id) => setVillage(saved.id, id || null)}
        options={[
          { value: "", label: "Any village" },
          ...villages.map((v) => ({ value: v.id, label: labelOf(v) })),
        ]}
      />
    </Field>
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
    const max = layout.village ? maxHallLevel(bundle, layout.village) : maxTownHall;
    return tidyLayout(bundle, { ...layout, townHall: Math.min(layout.townHall, max) });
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
        maxTownHall={layout.village ? maxHallLevel(bundle, layout.village) : maxTownHall}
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

/**
 * The base's link in the game. Cocoon can't put a base into the game, which keeps layouts on its
 * own servers; but the link "Copy Layout Link" gives can be kept here and opened from any device.
 */
function GameLink({ saved }: { saved: SavedLayout }) {
  const setGameLink = useLayouts((state) => state.setGameLink);
  const [text, setText] = useState("");
  const link = saved.gameLink ? readGameLayoutLink(saved.gameLink) : null;
  const village = layoutVillage(saved);
  const hall = hallName(village);

  if (link) {
    const elsewhere =
      link.village !== village
        ? `This link is for ${link.village === "builderBase" ? "a Builder Base" : "a home village"}.`
        : link.hallLevel && link.hallLevel !== saved.townHall
          ? `This link is for ${hall} ${link.hallLevel}.`
          : null;
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm">
        <a
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ size: "sm" })}
        >
          <ExternalLink aria-hidden />
          Open in Clash of Clans
        </a>
        <span className="mr-auto text-muted">
          {elsewhere ?? "The game's own copy of this base."}
        </span>
        <Button variant="ghost" size="sm" onClick={() => setGameLink(saved.id, null)}>
          <X aria-hidden />
          Forget link
        </Button>
      </div>
    );
  }
  const problem = text.trim() && !readGameLayoutLink(text);
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm">
      <Field label="Game link" stacked>
        <Input
          value={text}
          placeholder="https://link.clashofclans.com/en?action=OpenLayout&id=…"
          onValueChange={(value) => {
            setText(value);
            if (readGameLayoutLink(value)) {
              setGameLink(saved.id, value);
              setText("");
            }
          }}
        />
      </Field>
      {problem ? (
        <p className="text-danger text-xs">That isn't a layout link from the game.</p>
      ) : (
        <p className="text-muted text-xs">
          Layouts live on the game's servers, so a base can't be sent from here. Build it in the
          game, tap Copy Layout Link in its layout editor and paste the link here to open it from
          any device.
        </p>
      )}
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
          <TownHallSelect
            label={hallName(layoutVillage(layout))}
            value={townHall}
            max={maxTownHall}
            onValueChange={onTownHallChange}
          />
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
