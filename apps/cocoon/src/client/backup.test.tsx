import { VillageExport } from "@cocoon/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { applyRestore, createBackup, type Kept, kept, parseBackup, planRestore } from "./backup";
import { DEFAULT_EQUIPMENT_PLAN, useEquipmentPlans } from "./equipmentPlan";
import { useLayouts } from "./layouts";
import { createAppRouter } from "./router";
import { useVillages } from "./villages";

const goals = (target: number) => ({
  ...DEFAULT_EQUIPMENT_PLAN,
  pieces: { "rage-vial": { current: 1, target } },
});
const reset = () => {
  localStorage.clear();
  useVillages.setState({ villages: {}, removed: {}, currentId: null, history: {} });
  useLayouts.setState({ layouts: {} });
  useEquipmentPlans.setState({ plans: {} });
};
/** Fills the stores and returns their backup, as the file has it. */
const fill = () => {
  useVillages
    .getState()
    .save(VillageExport.parse({ tag: "#AAA", buildings: [{ data: 1000001, lvl: 9 }] }), "Main");
  useVillages.getState().updateSettings("#AAA", { builders: 5 });
  useLayouts.getState().create("War base", { townHall: 9, placements: [] }, "#AAA");
  useEquipmentPlans.getState().set("#AAA", goals(9));
  return JSON.stringify(createBackup(kept()));
};
const read = (text: string) => {
  const parsed = parseBackup(text);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed.backup;
};

beforeEach(reset);

describe("backups", () => {
  it("brings everything back into an empty browser", () => {
    const text = fill();
    const before = kept();
    reset();
    const plan = planRestore(kept(), read(text));
    expect(plan).toMatchObject({
      villages: { added: 1, same: 0 },
      layouts: { added: 1 },
      goals: { added: 1 },
    });
    applyRestore(plan);
    expect(kept()).toEqual(before);
    expect(useVillages.getState().currentId).toBe("#AAA");
  });

  it("keeps newer copies and goals already here, and deletes nothing", () => {
    const backup = read(fill());
    const here = kept();
    const newer: Kept = {
      ...here,
      villages: Object.fromEntries(
        Object.entries(here.villages).map(([id, v]) => [
          id,
          { ...v, label: "Renamed", updatedAt: v.updatedAt + 1 },
        ]),
      ),
      layouts: Object.fromEntries(
        Object.values(here.layouts).flatMap((l) => [
          [l.id, { ...l, name: "Edited", updatedAt: l.updatedAt + 1 }],
          ["other", { ...l, id: "other" }],
        ]),
      ),
      plans: { "#AAA": goals(12) },
    };
    const plan = planRestore(newer, backup);
    expect(plan.result).toEqual(newer);
    expect(plan.villages).toEqual({ added: 0, updated: 0, same: 1 });
    // An older copy here is replaced, and a plan without goals takes the backup's.
    const older = planRestore(
      {
        ...here,
        villages: Object.fromEntries(
          Object.entries(here.villages).map(([id, v]) => [id, { ...v, updatedAt: 1 }]),
        ),
        plans: { "#AAA": goals(1) },
      },
      backup,
    );
    expect(older.villages.updated).toBe(1);
    expect(older.result.plans["#AAA"]).toEqual(goals(9));
  });

  it("brings back a removed village so that a sync keeps it", () => {
    const backup = read(fill());
    useVillages.getState().remove("#AAA");
    const now = Date.now() + 1_000;
    const { result } = planRestore(kept(), backup, now);
    expect(result.removed).toEqual({});
    expect(result.villages["#AAA"]?.updatedAt).toBe(now);
  });

  it("turns down other files", () => {
    expect(parseBackup("nope")).toHaveProperty("error");
    expect(parseBackup('{"tag":"#2PP","buildings":[]}')).toHaveProperty("error");
    expect(parseBackup('{"app":"cocoon","version":2}')).toMatchObject({
      error: expect.stringContaining("newer"),
    });
    expect(parseBackup('{"app":"cocoon","version":1,"villages":[{}]}')).toMatchObject({
      error: expect.stringContaining("damaged"),
    });
  });

  it("restores from the home page and lists the layout on its village", async () => {
    const text = fill();
    reset();
    const router = createAppRouter({ initialPath: "/" });
    const screen = await render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.getByRole("button", { name: /^Back up or restore/ }).click();
    await expect.element(screen.getByRole("button", { name: "Save a backup" })).toBeVisible();
    await userEvent.upload(
      screen.getByLabelText("Backup file"),
      new File([text], "cocoon.json", { type: "application/json" }),
    );
    await expect.element(screen.getByText("Villages: 1 to add")).toBeVisible();
    expect(kept().villages).toEqual({});
    await screen.getByRole("button", { name: "Restore", exact: true }).click();
    await expect.element(screen.getByText("Restored.")).toBeVisible();
    await screen.getByRole("link", { name: /^Main/ }).click();
    await screen
      .getByRole("navigation", { name: "Layouts for this village" })
      .getByRole("link", { name: "War base" })
      .click();
    await expect
      .element(screen.getByRole("combobox", { name: "Made for" }))
      .toHaveTextContent("Main");
    await screen.getByRole("combobox", { name: "Made for" }).click();
    await screen.getByRole("option", { name: "Any village" }).click();
    expect(Object.values(kept().layouts)[0]).not.toHaveProperty("villageId");
  });
});
