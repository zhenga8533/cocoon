import type { VillageExport } from "@cocoon/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import type { SyncedVillage, VillageSync } from "../shared/villages";
import { useSyncStatus, useVillageSync } from "./villageSync";
import { useVillages } from "./villages";

const exportOf = (tag: string): VillageExport => ({
  tag,
  buildings: [{ data: 1000001, lvl: 15 }],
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

const remote = (id: string, updatedAt: number, label = id): SyncedVillage => ({
  id,
  label,
  savedAt: new Date(updatedAt).toISOString(),
  updatedAt,
  village: exportOf(id),
});

beforeEach(() => {
  useVillages.setState({ villages: {}, removed: {}, currentId: null, syncedTo: null, history: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("saved villages store", () => {
  it("remembers removals until the village is saved again", () => {
    const { save, remove } = useVillages.getState();
    save(exportOf("#A"));
    remove("#A");
    expect(Object.keys(useVillages.getState().removed)).toEqual(["#A"]);
    save(exportOf("#A"));
    expect(useVillages.getState().removed).toEqual({});
  });

  it("takes in newer villages and removals from the account", () => {
    const { save, updateVillage, applySync } = useVillages.getState();
    save(exportOf("#A"));
    save(exportOf("#B"));
    updateVillage("#A", { ...exportOf("#A"), timestamp: 1 });
    const later = Date.now() + 1000;
    applySync({
      villages: [remote("#A", later, "From phone"), remote("#C", later)],
      removed: { "#B": later },
    });
    const state = useVillages.getState();
    expect(Object.keys(state.villages).sort()).toEqual(["#A", "#C"]);
    expect(state.villages["#A"]?.label).toBe("From phone");
    // The undo steps were for the copy that was replaced; the current village was removed.
    expect(state.history["#A"]).toBeUndefined();
    expect(state.currentId).toBe("#A");
  });

  it("dates changes after what another device with a fast clock did", () => {
    const { save, remove, updateSettings, applySync } = useVillages.getState();
    const ahead = Date.now() + 3_600_000;
    applySync({ villages: [remote("#A", ahead)], removed: { "#B": ahead } });
    updateSettings("#A", { builders: 3 });
    save(exportOf("#B"));
    applySync({ villages: [remote("#A", ahead)], removed: { "#B": ahead } });
    const { villages } = useVillages.getState();
    expect(villages["#A"]?.settings?.builders).toBe(3);
    expect(villages["#B"]).toBeDefined();
    remove("#A");
    applySync({ villages: [remote("#A", ahead + 1)], removed: {} });
    expect(useVillages.getState().villages["#A"]).toBeUndefined();
  });

  it("doesn't carry one account's removals to another", () => {
    const { save, remove, startSync } = useVillages.getState();
    startSync("#ONE");
    save(exportOf("#A"));
    remove("#A");
    startSync("#ONE");
    expect(Object.keys(useVillages.getState().removed)).toEqual(["#A"]);
    startSync("#TWO");
    expect(useVillages.getState().removed).toEqual({});
  });

  it("keeps this device's newer changes", () => {
    const { save, applySync } = useVillages.getState();
    save(exportOf("#A"), "Mine");
    applySync({ villages: [remote("#A", 1, "Older")], removed: {} });
    expect(useVillages.getState().villages["#A"]?.label).toBe("Mine");
  });
});

function Sync() {
  useVillageSync();
  return null;
}

describe("useVillageSync", () => {
  it("syncs once signed in, then after each change", async () => {
    useVillages.getState().save(exportOf("#A"));
    const sent: VillageSync[] = [];
    vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/me") return Response.json({ account: { tag: "#A", name: "Chief" } });
      if (url === "/api/villages/sync") {
        const body = JSON.parse(String(init?.body)) as VillageSync;
        sent.push(body);
        return Response.json({ villages: [...body.villages, remote("#PHONE", 5)], removed: {} });
      }
      return new Response("not found", { status: 404 });
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={queryClient}>
        <Sync />
      </QueryClientProvider>,
    );

    await expect
      .poll(() => Object.keys(useVillages.getState().villages).sort())
      .toEqual(["#A", "#PHONE"]);
    expect(sent[0]?.villages.map((v) => v.id)).toEqual(["#A"]);
    await expect.poll(() => useSyncStatus.getState().state).toBe("synced");

    useVillages.getState().remove("#PHONE");
    await expect.poll(() => sent.length, { timeout: 4000 }).toBe(2);
    expect(Object.keys(sent[1]?.removed ?? {})).toEqual(["#PHONE"]);
  });
});
