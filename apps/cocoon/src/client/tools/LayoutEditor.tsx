import { artUrl } from "@cocoon/assets";
import {
  arcOf,
  type Defense,
  defenseOf,
  facingOf,
  fits,
  generateLayout,
  isWall,
  LAYOUT_SIZE,
  type Layout,
  type LayoutPiece,
  layoutCoverage,
  layoutLevel,
  layoutStages,
  layoutVillage,
  modeOf,
  occupancy,
  type Placement,
  placedCounts,
  stageOf,
  stagePieces,
  tidyLayout,
} from "@cocoon/core";
import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import {
  MousePointer2,
  Redo2,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import { useArt } from "../art";
import { GameIcon } from "../components/GameIcon";
import { hallName, newSeed } from "../layouts";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { cn } from "../ui/cn";
import { Select } from "../ui/Select";
import { CoverageCard, type CoverageView, HeatLegend, heatOpacity } from "./LayoutCoverage";

const ZOOMS = [1, 1.5, 2, 3] as const;
/** How many steps back undo can go. */
const UNDO_LIMIT = 100;

interface Drag {
  index: number;
  /** Tile grabbed, relative to the piece's top-left tile. */
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  moved: boolean;
}

/**
 * Draws a base on the 44 by 44 village map: pick a building, trap or wall and tap the map to place
 * it (drag to lay a line of walls); drag a placed piece to move it, or tap it to select, then
 * remove it or nudge it with the arrow keys. With a mouse, right-click (or right-drag) removes
 * pieces and Alt-click picks up a piece's kind to place more. Changes can be undone. A Builder Base
 * with stages is drawn a stage at a time.
 */
export function LayoutEditor({
  bundle,
  layout: whole,
  onChange: onWholeChange,
}: {
  bundle: GameDataBundle;
  layout: Layout;
  onChange: (layout: Layout) => void;
}) {
  const art = useArt();
  // Undo and redo: whole layouts before and after the one on show. A drag (laying walls, moving or
  // erasing) is one step however many changes it makes.
  const [history, setHistory] = useState<{ past: Layout[]; future: Layout[] }>({
    past: [],
    future: [],
  });
  const gesture = useRef<{ start: Layout; changed: boolean } | null>(null);
  const commit = (next: Layout) => {
    if (gesture.current) gesture.current.changed = true;
    else setHistory((h) => ({ past: [...h.past.slice(-(UNDO_LIMIT - 1)), whole], future: [] }));
    onWholeChange(next);
  };
  const startGesture = () => {
    gesture.current = { start: whole, changed: false };
  };
  const endGesture = () => {
    const ended = gesture.current;
    gesture.current = null;
    if (!ended?.changed) return;
    const { start } = ended;
    setHistory((h) => ({ past: [...h.past.slice(-(UNDO_LIMIT - 1)), start], future: [] }));
  };
  const undo = () => {
    const previous = history.past.at(-1);
    if (!previous) return;
    setHistory({ past: history.past.slice(0, -1), future: [whole, ...history.future] });
    onWholeChange(previous);
    setSelected(null);
  };
  const redo = () => {
    const next = history.future[0];
    if (!next) return;
    setHistory({ past: [...history.past, whole], future: history.future.slice(1) });
    onWholeChange(next);
    setSelected(null);
  };
  const village = layoutVillage(whole);
  const hall = hallName(village);
  const stages = useMemo(
    () => layoutStages(bundle, whole.townHall, village),
    [bundle, whole.townHall, village],
  );
  const [chosenStage, setChosenStage] = useState(1);
  const stage = stages.includes(chosenStage) ? chosenStage : 1;
  // The editor works on the stage on show; changes go back into the whole layout.
  const layout = useMemo(
    () => ({ ...whole, placements: whole.placements.filter((p) => stageOf(p) === stage) }),
    [whole, stage],
  );
  const onChange = (next: Layout) => {
    commit({
      ...whole,
      placements: [
        ...whole.placements.filter((p) => stageOf(p) !== stage),
        ...next.placements.map((p): Placement => {
          const { stage: _, ...rest } = p;
          return stage > 1 ? { ...rest, stage } : rest;
        }),
      ],
    });
  };
  const rules = useMemo(() => stagePieces(bundle, whole, stage), [bundle, whole, stage]);
  const pieces = rules.pieces;
  const items = useMemo(() => new Map(bundle.items.map((item) => [item.id, item])), [bundle]);
  const sizeOf = (id: number) => items.get(id)?.size ?? 1;
  // biome-ignore lint/correctness/useExhaustiveDependencies: sizeOf only reads `items`.
  const grid = useMemo(() => occupancy(layout.placements, sizeOf), [layout.placements, items]);
  const counts = placedCounts(layout.placements);
  const allowed = new Map(pieces.map((piece) => [piece.item.id, piece.allowed]));
  const capsUsed = rules.caps.map((cap) => ({
    ...cap,
    used: layout.placements.filter((p) => cap.ids.has(p.id)).length,
  }));
  /** How many more of `id` the stage's caps on defenses and traps leave room for. */
  const capRoom = (id: number, placements: readonly Placement[] = layout.placements) =>
    Math.min(
      Number.POSITIVE_INFINITY,
      ...rules.caps
        .filter((cap) => cap.ids.has(id))
        .map((cap) => cap.max - placements.filter((p) => cap.ids.has(p.id)).length),
    );
  const over = whole.placements.length - tidyLayout(bundle, whole).placements.length;
  /** The other stage holding a piece this stage has no room for, if any. */
  const heldIn = (id: number) =>
    whole.placements.find((p) => p.id === id && stageOf(p) !== stage)?.stage ?? 1;
  const coverage = useMemo(() => layoutCoverage(layout, items), [layout, items]);
  const defenses = useMemo(
    () =>
      new Map<number, Defense | null>(
        pieces.map((p) => [p.item.id, defenseOf(p.item, layout.townHall)]),
      ),
    [pieces, layout.townHall],
  );

  const [tool, setTool] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [painting, setPainting] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [view, setView] = useState<CoverageView>("pieces");
  /** Where a one-way defense being placed will point. */
  const [toolFacing, setToolFacing] = useState(0);
  const heatTiles = useMemo(() => {
    if (view === "pieces") return [];
    const tiles: { tile: number; count: number }[] = [];
    coverage[view].forEach((count, tile) => {
      if (count > 0) tiles.push({ tile, count });
    });
    return tiles;
  }, [coverage, view]);
  const svg = useRef<SVGSVGElement>(null);
  // The newest layout, for pointer moves that come faster than renders (laying walls).
  const latest = useRef(layout);
  latest.current = layout;
  const lastPainted = useRef<{ x: number; y: number } | null>(null);

  const left = (id: number) =>
    Math.min((allowed.get(id) ?? 0) - (counts.get(id) ?? 0), capRoom(id));
  const toolPiece = tool === null ? undefined : pieces.find((p) => p.item.id === tool);
  const selectedPlacement = selected === null ? undefined : layout.placements[selected];

  const tileAt = (event: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return { x: -1, y: -1 };
    return {
      x: Math.floor(((event.clientX - box.left) / box.width) * LAYOUT_SIZE),
      y: Math.floor(((event.clientY - box.top) / box.height) * LAYOUT_SIZE),
    };
  };
  /** Where a new piece goes when the pointer is on `tile`: centred on it. */
  const ghostAt = (tile: { x: number; y: number }, size: number) => ({
    x: tile.x - Math.floor((size - 1) / 2),
    y: tile.y - Math.floor((size - 1) / 2),
  });

  const place = (id: number, x: number, y: number, facing = 0) => {
    const current = latest.current;
    const size = sizeOf(id);
    const remaining = Math.min(
      (allowed.get(id) ?? 0) - (placedCounts(current.placements).get(id) ?? 0),
      capRoom(id, current.placements),
    );
    if (remaining <= 0 || !fits(occupancy(current.placements, sizeOf), size, x, y)) return false;
    const placement: Placement = { id, x, y, ...(facing ? { facing } : {}) };
    const next = { ...current, placements: [...current.placements, placement] };
    latest.current = next;
    onChange(next);
    if (remaining <= 1) setTool(null);
    return true;
  };
  /** Lays walls on every tile from the last one laid to (x, y), so a fast drag leaves no gaps. */
  const paintTo = (id: number, x: number, y: number) => {
    const from = lastPainted.current ?? { x, y };
    const steps = Math.max(Math.abs(x - from.x), Math.abs(y - from.y));
    for (let i = 1; i <= steps; i++) {
      place(
        id,
        Math.round(from.x + ((x - from.x) * i) / steps),
        Math.round(from.y + ((y - from.y) * i) / steps),
      );
    }
    lastPainted.current = { x, y };
  };
  const move = (index: number, x: number, y: number) => {
    const placement = layout.placements[index];
    if (!placement || !fits(grid, sizeOf(placement.id), x, y, index)) return;
    onChange({
      ...layout,
      placements: layout.placements.map((p, i) => (i === index ? { ...p, x, y } : p)),
    });
  };
  /** Switches a defense's mode; only one of a kind can be geared up, so the others switch back. */
  const setAlt = (index: number, alt: boolean, gearUp: boolean) => {
    const target = layout.placements[index];
    if (!target) return;
    onChange({
      ...layout,
      placements: layout.placements.map((p, i): Placement => {
        const { alt: _, ...rest } = p;
        if (i === index) return alt ? { ...rest, alt: true } : rest;
        if (alt && gearUp && p.id === target.id) return rest;
        return p;
      }),
    });
  };
  /** Turns a one-way defense by one of its steps: clockwise for 1, the other way for -1. */
  const turn = (index: number, direction: 1 | -1) => {
    const placement = layout.placements[index];
    const defense = placement && defenses.get(placement.id);
    if (!placement || !defense?.arc) return;
    const facing = (facingOf(defense, placement) + direction * defense.arc.stepDegrees + 360) % 360;
    const { facing: _, ...rest } = placement;
    onChange({
      ...layout,
      placements: layout.placements.map((p, i) =>
        i === index ? { ...rest, ...(facing ? { facing } : {}) } : p,
      ),
    });
  };
  const turnTool = (direction: 1 | -1) => {
    const step = toolPiece && defenses.get(toolPiece.item.id)?.arc?.stepDegrees;
    if (step) setToolFacing((f) => (Math.round(f / step) * step + direction * step + 360) % 360);
  };
  const remove = (index: number) => {
    onChange({ ...layout, placements: layout.placements.filter((_, i) => i !== index) });
    setSelected(null);
  };
  const onMap = (tile: { x: number; y: number }) =>
    tile.x >= 0 && tile.y >= 0 && tile.x < LAYOUT_SIZE && tile.y < LAYOUT_SIZE;
  /** Removes whatever covers `tile`, for right-clicks and right-drags. */
  const eraseAt = (tile: { x: number; y: number }) => {
    if (!onMap(tile)) return;
    const current = latest.current;
    const index = occupancy(current.placements, sizeOf)[tile.y * LAYOUT_SIZE + tile.x] ?? -1;
    if (index < 0) return;
    const next = { ...current, placements: current.placements.filter((_, i) => i !== index) };
    latest.current = next;
    onChange(next);
    setSelected(null);
  };
  /** Takes up the kind of piece on `tile` as the tool, to place more of it. */
  const pickAt = (tile: { x: number; y: number }) => {
    const index = onMap(tile) ? (grid[tile.y * LAYOUT_SIZE + tile.x] ?? -1) : -1;
    const placement = layout.placements[index];
    if (!placement) return;
    if (left(placement.id) > 0) {
      setTool(placement.id);
      setSelected(null);
    } else {
      setSelected(index);
    }
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const tile = tileAt(event);
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      event.preventDefault();
      pickAt(tile);
      return;
    }
    if (event.button === 2) {
      startGesture();
      setErasing(true);
      eraseAt(tile);
      svg.current?.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    startGesture();
    if (toolPiece) {
      const at = ghostAt(tile, toolPiece.size);
      place(toolPiece.item.id, at.x, at.y, defenses.get(toolPiece.item.id)?.arc ? toolFacing : 0);
      if (isWall(toolPiece.item)) {
        setPainting(true);
        lastPainted.current = at;
        svg.current?.setPointerCapture(event.pointerId);
      }
      return;
    }
    const index = grid[tile.y * LAYOUT_SIZE + tile.x] ?? -1;
    const placement = layout.placements[index];
    if (index < 0 || !placement) {
      setSelected(null);
      return;
    }
    setSelected(index);
    setDrag({
      index,
      grabX: tile.x - placement.x,
      grabY: tile.y - placement.y,
      x: placement.x,
      y: placement.y,
      moved: false,
    });
    svg.current?.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const tile = tileAt(event);
    setHover(tile);
    if (painting && toolPiece) paintTo(toolPiece.item.id, tile.x, tile.y);
    if (erasing) eraseAt(tile);
    if (drag) {
      const x = tile.x - drag.grabX;
      const y = tile.y - drag.grabY;
      if (x !== drag.x || y !== drag.y) setDrag({ ...drag, x, y, moved: true });
    }
  };
  const onPointerUp = () => {
    if (drag?.moved) move(drag.index, drag.x, drag.y);
    setDrag(null);
    setPainting(false);
    setErasing(false);
    lastPainted.current = null;
    endGesture();
  };
  /** Ctrl+Z undoes; Ctrl+Shift+Z or Ctrl+Y redoes. Text boxes keep their own undo. */
  const onEditorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if ((key === "z" && event.shiftKey) || key === "y") {
      event.preventDefault();
      redo();
    }
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "Escape") {
      setTool(null);
      setSelected(null);
      return;
    }
    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      const direction = event.shiftKey ? -1 : 1;
      if (toolPiece) turnTool(direction);
      else if (selected !== null) turn(selected, direction);
      return;
    }
    if (selected === null || !selectedPlacement) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(selected);
      return;
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (!step) return;
    event.preventDefault();
    move(selected, selectedPlacement.x + (step[0] ?? 0), selectedPlacement.y + (step[1] ?? 0));
  };

  const iconUrl = (item: Upgradable) =>
    art ? artUrl(art, item.key, layoutLevel(item, layout.townHall)) : null;
  const defenseFor = (id: number) => {
    if (defenses.has(id)) return defenses.get(id) ?? null;
    const item = items.get(id);
    return item ? defenseOf(item, layout.townHall) : null;
  };
  /** Where a placed piece points, for one-way defenses. */
  const facingFor = (placement: Placement) => {
    const defense = defenseFor(placement.id);
    return defense?.arc ? facingOf(defense, placement) : undefined;
  };
  const toolArc = toolPiece ? defenseFor(toolPiece.item.id)?.arc : undefined;
  const selectedDefense = selectedPlacement ? defenseFor(selectedPlacement.id) : null;

  const ghost = toolPiece && hover ? ghostAt(hover, toolPiece.size) : null;
  const ghostFits =
    ghost && toolPiece
      ? left(toolPiece.item.id) > 0 && fits(grid, toolPiece.size, ghost.x, ghost.y)
      : false;
  const dragged = drag ? layout.placements[drag.index] : undefined;
  const dragFits =
    drag && dragged ? fits(grid, sizeOf(dragged.id), drag.x, drag.y, drag.index) : false;

  const heatLayer = view !== "pieces" && (
    <g pointerEvents="none" className="fill-heat" data-testid="heat-map">
      {heatTiles.map(({ tile, count }) => (
        <rect
          key={tile}
          x={tile % LAYOUT_SIZE}
          y={Math.floor(tile / LAYOUT_SIZE)}
          width={1}
          height={1}
          opacity={heatOpacity(count)}
        />
      ))}
    </g>
  );

  // Range rings: the selected defense where it stands (or where it's being dragged), and a new
  // one under the pointer.
  const rings: { placement: Placement; size: number }[] = [];
  if (drag?.moved && dragged)
    rings.push({ placement: { ...dragged, x: drag.x, y: drag.y }, size: sizeOf(dragged.id) });
  else if (selectedPlacement)
    rings.push({ placement: selectedPlacement, size: sizeOf(selectedPlacement.id) });
  if (ghost && toolPiece)
    rings.push({
      placement: { id: toolPiece.item.id, ...ghost, ...(toolArc ? { facing: toolFacing } : {}) },
      size: toolPiece.size,
    });

  const groups: { label: string; pieces: LayoutPiece[] }[] = [
    {
      label: "Buildings",
      pieces: pieces.filter((p) => p.item.kind === "building" && !isWall(p.item)),
    },
    { label: "Traps", pieces: pieces.filter((p) => p.item.kind === "trap") },
    { label: "Walls", pieces: pieces.filter((p) => isWall(p.item)) },
  ];
  const total = pieces.reduce((sum, piece) => sum + piece.allowed, 0);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: catches the undo and redo shortcuts from anywhere in the editor.
    <div
      onKeyDown={onEditorKeyDown}
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <div className="flex min-w-0 flex-col gap-3">
        {stages.length > 1 && (
          <fieldset className="flex self-start rounded-lg border border-line bg-surface-2 p-0.5 text-sm">
            <legend className="sr-only">Stage</legend>
            {stages.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={stage === value}
                onClick={() => {
                  setChosenStage(value);
                  setSelected(null);
                  setTool(null);
                  setDrag(null);
                }}
                className={cn(
                  "rounded-md px-3 py-1 font-medium transition-colors",
                  stage === value ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg",
                )}
              >
                Stage {value}
              </button>
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="icon"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={history.past.length === 0}
            onClick={undo}
          >
            <Undo2 aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={history.future.length === 0}
            onClick={redo}
          >
            <Redo2 aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Zoom out"
            disabled={zoom === 0}
            onClick={() => setZoom((z) => Math.max(0, z - 1))}
          >
            <ZoomOut aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Zoom in"
            disabled={zoom === ZOOMS.length - 1}
            onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
          >
            <ZoomIn aria-hidden />
          </Button>
          <fieldset className="flex rounded-lg border border-line bg-surface-2 p-0.5 text-sm">
            <legend className="sr-only">Show</legend>
            {(
              [
                ["pieces", "Pieces"],
                ["ground", "Ground cover"],
                ["air", "Air cover"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "rounded-md px-2.5 py-1 transition-colors",
                  view === value ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <span className="mr-auto text-muted text-sm tabular-nums">
            {layout.placements.length} of {total} placed
          </span>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm">
                <Sparkles aria-hidden />
                Generate
              </Button>
            }
            title="Generate a base?"
            description={`A new ${hall} ${whole.townHall} base takes the place of what's on the map${stages.length > 1 ? ", in every stage" : ""}.`}
            confirmLabel="Generate"
            onConfirm={() => {
              commit(generateLayout(bundle, whole.townHall, { seed: newSeed(), village }));
              setSelected(null);
              setTool(null);
            }}
          />
          {layout.placements.length > 0 && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm">
                  <Trash2 aria-hidden />
                  Clear
                </Button>
              }
              title={stages.length > 1 ? `Clear stage ${stage}?` : "Clear the map?"}
              description={`Every building, trap and wall comes off ${stages.length > 1 ? "this stage's" : "the"} map.`}
              confirmLabel="Clear"
              onConfirm={() => {
                onChange({ ...layout, placements: [] });
                setSelected(null);
              }}
            />
          )}
        </div>

        <p aria-live="polite" className="min-h-5 text-sm">
          {toolPiece ? (
            <>
              Placing <span className="font-medium">{toolPiece.item.name}</span>
              {isWall(toolPiece.item) ? ": tap or drag across the map." : ": tap the map."}{" "}
              <span className="text-muted max-sm:hidden">Right-click removes. </span>
              {toolArc && (
                <>
                  <TurnButtons onTurn={turnTool} />{" "}
                </>
              )}
              <button
                type="button"
                className="text-accent underline-offset-2 hover:underline"
                onClick={() => setTool(null)}
              >
                Done
              </button>
            </>
          ) : selectedPlacement ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <span className="font-medium">{items.get(selectedPlacement.id)?.name}</span>
                <span className="text-muted">
                  {" "}
                  · drag it, or use the arrow keys{selectedDefense?.arc ? "; R turns it" : ""}
                </span>
              </span>
              {selectedDefense?.arc && (
                <TurnButtons onTurn={(direction) => turn(selected ?? -1, direction)} />
              )}
              {selectedDefense?.alternate && (
                <Select
                  aria-label="Mode"
                  value={selectedPlacement.alt ? "alt" : "normal"}
                  onValueChange={(value) =>
                    setAlt(
                      selected ?? -1,
                      value === "alt",
                      selectedDefense.alternate?.gearUp ?? false,
                    )
                  }
                  options={[
                    { value: "normal", label: selectedDefense.normal.name ?? "Normal" },
                    {
                      value: "alt",
                      label: `${selectedDefense.alternate.name ?? "Other mode"}${selectedDefense.alternate.gearUp ? " (geared up)" : ""}`,
                    },
                  ]}
                />
              )}
              <Button variant="ghost" size="sm" onClick={() => remove(selected ?? -1)}>
                <X aria-hidden />
                Remove
              </Button>
            </span>
          ) : (
            <span className="text-muted">
              Pick something to place, or drag a piece to move it.
              <span className="max-sm:hidden">
                {" "}
                Right-click removes a piece; Alt-click picks up its kind to place more.
              </span>
            </span>
          )}
        </p>

        {over > 0 && (
          <p className="flex flex-wrap items-center gap-3 text-danger text-sm">
            {over === 1 ? "1 piece is" : `${over} pieces are`} more than {hall} {whole.townHall}{" "}
            allows.
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                commit(tidyLayout(bundle, whole));
                setSelected(null);
              }}
            >
              Remove extras
            </Button>
          </p>
        )}

        <div className="max-h-[80vh] overflow-auto rounded-xl border border-line shadow-card">
          <svg
            ref={svg}
            role="application"
            aria-label="Village map"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the map takes focus so the arrow keys and Delete act on the selected piece.
            tabIndex={0}
            viewBox={`0 0 ${LAYOUT_SIZE} ${LAYOUT_SIZE}`}
            style={{ width: `${(ZOOMS[zoom] ?? 1) * 100}%` }}
            className={cn(
              "block aspect-square select-none",
              toolPiece ? "cursor-crosshair touch-none" : "touch-pan-x touch-pan-y",
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => setHover(null)}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={onKeyDown}
          >
            <defs>
              <pattern id="layout-ground" width="2" height="2" patternUnits="userSpaceOnUse">
                <rect width="2" height="2" className="fill-surface-2" />
                <rect width="1" height="1" className="fill-surface-3" />
                <rect x="1" y="1" width="1" height="1" className="fill-surface-3" />
              </pattern>
              <pattern id="layout-grass" width="2" height="2" patternUnits="userSpaceOnUse">
                <rect width="2" height="2" className="fill-grass" />
                <rect width="1" height="1" className="fill-grass-2" />
                <rect x="1" y="1" width="1" height="1" className="fill-grass-2" />
              </pattern>
            </defs>
            <rect
              width={LAYOUT_SIZE}
              height={LAYOUT_SIZE}
              fill={view === "pieces" ? "url(#layout-grass)" : "url(#layout-ground)"}
            />
            {heatLayer}
            {layout.placements.map((placement, index) => {
              const item = items.get(placement.id);
              if (!item) return null;
              const moving = drag?.index === index && drag.moved;
              return (
                <PieceView
                  // Placements have no identity beyond their place in the list.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                  key={index}
                  item={item}
                  x={placement.x}
                  y={placement.y}
                  size={sizeOf(placement.id)}
                  url={iconUrl(item)}
                  selected={selected === index}
                  faded={moving}
                  bare={view !== "pieces"}
                  facing={facingFor(placement)}
                />
              );
            })}
            {drag?.moved && dragged && items.get(dragged.id) && (
              <PieceView
                item={items.get(dragged.id) as Upgradable}
                x={drag.x}
                y={drag.y}
                size={sizeOf(dragged.id)}
                url={iconUrl(items.get(dragged.id) as Upgradable)}
                invalid={!dragFits}
                facing={facingFor(dragged)}
                ghost
              />
            )}
            {ghost && toolPiece && (
              <PieceView
                item={toolPiece.item}
                x={ghost.x}
                y={ghost.y}
                size={toolPiece.size}
                url={iconUrl(toolPiece.item)}
                invalid={!ghostFits}
                facing={toolArc ? toolFacing : undefined}
                ghost
              />
            )}
            {rings.map(({ placement, size }) => {
              const defense = defenseFor(placement.id);
              if (!defense) return null;
              const mode = modeOf(defense, placement);
              const arc = arcOf(defense, placement);
              const cx = placement.x + size / 2;
              const cy = placement.y + size / 2;
              return (
                <g
                  key={`${placement.x},${placement.y}`}
                  pointerEvents="none"
                  fill="none"
                  className="stroke-fg"
                  strokeWidth={0.12}
                  data-testid="range-ring"
                >
                  {arc ? (
                    <path
                      d={sectorPath(
                        cx,
                        cy,
                        mode.minRange ?? 0,
                        mode.range,
                        arc.facing,
                        arc.degrees,
                      )}
                      className="fill-fg/8"
                    />
                  ) : (
                    <>
                      <circle cx={cx} cy={cy} r={mode.range} className="fill-fg/8" />
                      {mode.minRange && (
                        <circle cx={cx} cy={cy} r={mode.minRange} strokeDasharray="0.4 0.3" />
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        {view !== "pieces" && <HeatLegend view={view} />}
        <CoverageCard
          layout={layout}
          coverage={coverage}
          items={items}
          view={view}
          onSelect={(index) => {
            setTool(null);
            setSelected(index);
          }}
        />
      </div>

      <Card
        title="Pieces"
        icon={<MousePointer2 />}
        description={`${hall} ${whole.townHall}${stages.length > 1 ? `, stage ${stage}` : ""}: pick one, then tap the map.`}
        className="lg:sticky lg:top-20"
      >
        {capsUsed.length > 0 && (
          <p className="text-muted text-sm">
            {capsUsed.map((cap, i) => (
              <span key={cap.group}>
                {i > 0 && " · "}
                <span className={cn(cap.used > cap.max && "font-medium text-danger")}>
                  {cap.group === "defenses" ? "Defenses" : "Traps"} {cap.used}/{cap.max}
                </span>
              </span>
            ))}
          </p>
        )}
        {groups.map(
          (group) =>
            group.pieces.length > 0 && (
              <section key={group.label} aria-label={group.label} className="flex flex-col gap-2">
                <h3 className="font-medium text-sm">{group.label}</h3>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
                  {group.pieces.map((piece) => {
                    const placed = counts.get(piece.item.id) ?? 0;
                    const active = tool === piece.item.id;
                    const elsewhere =
                      piece.allowed === 0 && placed === 0 ? heldIn(piece.item.id) : null;
                    return (
                      <li key={piece.item.id}>
                        <button
                          type="button"
                          aria-pressed={active}
                          aria-label={`Place ${piece.item.name}, ${
                            elsewhere
                              ? `all in stage ${elsewhere}`
                              : `${placed} of ${piece.allowed} placed`
                          }`}
                          disabled={left(piece.item.id) <= 0}
                          onClick={() => {
                            setTool(active ? null : piece.item.id);
                            setSelected(null);
                          }}
                          className={cn(
                            "relative flex w-full flex-col items-center gap-1 rounded-xl border bg-surface-2/80 px-1 pt-2 pb-1.5 transition-colors hover:border-accent hover:bg-surface-3 disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-surface-2/80",
                            active ? "border-accent bg-surface-3" : "border-line",
                          )}
                        >
                          <GameIcon
                            artKey={piece.item.key}
                            level={layoutLevel(piece.item, layout.townHall)}
                            className="size-9"
                            fallback={<Initial name={piece.item.name} className="size-9" />}
                          />
                          <span className="w-full truncate text-center text-[11px] text-muted leading-tight">
                            {piece.item.name}
                          </span>
                          <span
                            className={cn(
                              "text-[11px] tabular-nums leading-tight",
                              placed > piece.allowed && "font-medium text-danger",
                            )}
                          >
                            {elsewhere ? `In stage ${elsewhere}` : `${placed}/${piece.allowed}`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
        )}
      </Card>
    </div>
  );
}

function Initial({ name, className }: { name: string; className: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-surface-3 font-display text-muted",
        className,
      )}
    >
      {name.charAt(0)}
    </span>
  );
}

/** One piece on the map: its footprint, with its art on top when there is any. */
function PieceView({
  item,
  x,
  y,
  size,
  url,
  selected = false,
  faded = false,
  ghost = false,
  invalid = false,
  bare = false,
  facing,
}: {
  item: Upgradable;
  x: number;
  y: number;
  size: number;
  url: string | null;
  selected?: boolean;
  faded?: boolean;
  ghost?: boolean;
  invalid?: boolean;
  /** Drawn without its tile, so a heat map underneath shows through. */
  bare?: boolean;
  /** One-way defenses: where it points, in degrees clockwise from the top. */
  facing?: number | undefined;
}): ReactNode {
  const wall = isWall(item);
  return (
    <g
      transform={`translate(${x} ${y})`}
      opacity={faded ? 0.3 : ghost ? 0.75 : 1}
      style={{ touchAction: "none" }}
      pointerEvents={ghost ? "none" : undefined}
    >
      <title>{item.name}</title>
      <rect
        x={0.06}
        y={0.06}
        width={size - 0.12}
        height={size - 0.12}
        rx={wall ? 0.15 : 0.3}
        strokeWidth={selected || invalid ? 0.14 : 0.06}
        className={cn(
          bare ? "fill-none" : wall ? "fill-surface-3" : "fill-surface-2/70",
          invalid ? "stroke-danger" : selected ? "stroke-accent" : "stroke-line",
        )}
      />
      {!url && (
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={Math.min(1.2, size * 0.45)}
          className="fill-muted font-display"
        >
          {item.name.charAt(0)}
        </text>
      )}
      {url && (
        <image
          href={url}
          x={0.08}
          y={0.08}
          width={size - 0.16}
          height={size - 0.16}
          preserveAspectRatio="xMidYMid meet"
        />
      )}
      {facing !== undefined && (
        <polygon
          data-testid="facing"
          points={`${size / 2 - 0.35},0.5 ${size / 2 + 0.35},0.5 ${size / 2},0.05`}
          transform={`rotate(${facing} ${size / 2} ${size / 2})`}
          strokeWidth={0.06}
          className="fill-accent stroke-surface"
        />
      )}
    </g>
  );
}

/** A ring sector: the ground between radii `inner` and `outer`, `degrees` wide around `facing`. */
function sectorPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  facing: number,
  degrees: number,
): string {
  const point = (radius: number, angle: number) => {
    const radians = (angle * Math.PI) / 180;
    return `${cx + radius * Math.sin(radians)} ${cy - radius * Math.cos(radians)}`;
  };
  const from = facing - degrees / 2;
  const to = facing + degrees / 2;
  const large = degrees > 180 ? 1 : 0;
  const outerArc = `M ${point(outer, from)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, to)}`;
  return inner > 0
    ? `${outerArc} L ${point(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, from)} Z`
    : `${outerArc} L ${cx} ${cy} Z`;
}

/** Turn a one-way defense a step either way. */
function TurnButtons({ onTurn }: { onTurn: (direction: 1 | -1) => void }) {
  return (
    <span className="inline-flex gap-1 align-middle">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Turn left (Shift+R)"
        onClick={() => onTurn(-1)}
      >
        <RotateCcw aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Turn right (R)" onClick={() => onTurn(1)}>
        <RotateCw aria-hidden />
      </Button>
    </span>
  );
}
