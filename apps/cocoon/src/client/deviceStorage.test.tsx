import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { UnsavedNotice } from "./components/UnsavedNotice";
import { useUnsaved } from "./deviceStorage";
import { useVillages } from "./villages";

const KEY = "cocoon:villages";
const village = (tag: string) => ({
  tag,
  buildings: [{ data: 1000001, lvl: 5 }],
  traps: [],
  units: [],
  siege_machines: [],
  spells: [],
  heroes: [],
  pets: [],
  equipment: [],
  guardians: [],
  buildings2: [],
  traps2: [],
  units2: [],
  heroes2: [],
  helpers: [],
});

beforeEach(() => {
  useVillages.setState({ villages: {}, removed: {}, currentId: null, history: {} });
  useUnsaved.setState({ keys: [], dismissed: false });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Saves a village as another tab would: straight to storage, with an event here. */
function saveInOtherTab(id: string) {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  const at = Date.now();
  stored.state.villages[id] = {
    id,
    label: id,
    savedAt: new Date(at).toISOString(),
    updatedAt: at,
    village: village(id),
  };
  stored.state.currentId = id;
  localStorage.setItem(KEY, JSON.stringify(stored));
  window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
}

describe("saved data with several tabs open", () => {
  it("takes in what another tab saved, rather than writing over it", () => {
    const { save, select } = useVillages.getState();
    save(village("#A"));
    const mine = useVillages.getState().villages["#A"];
    saveInOtherTab("#B");
    // This tab stays on its own village, whose copy here is untouched.
    expect(useVillages.getState().currentId).toBe("#A");
    expect(useVillages.getState().villages["#A"]).toBe(mine);
    select("#A");
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    expect(Object.keys(stored.state.villages).sort()).toEqual(["#A", "#B"]);
  });
});

describe("a full storage", () => {
  it("keeps the change for now and says it isn't saved", async () => {
    const screen = await render(<UnsavedNotice />);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    useVillages.getState().save(village("#A"));
    expect(useVillages.getState().villages["#A"]).toBeDefined();
    setItem.mockRestore();
    await expect.element(screen.getByText(/couldn't be saved/)).toBeVisible();
    useVillages.getState().save(village("#B"));
    await expect.element(screen.getByText(/couldn't be saved/)).not.toBeInTheDocument();
  });
});
