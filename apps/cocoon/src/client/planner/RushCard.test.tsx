import { createSampleVillage, planVillage, profileRush, type RushCheck } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { RushCard } from "./RushCard";

const bundle = realBundle as GameDataBundle;
const show = (rush: RushCheck | null) => {
  if (!rush) throw new Error("no rush check");
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RushCard rush={rush} />
    </QueryClientProvider>,
  );
};

describe("RushCard", () => {
  it("shows walls and equipment apart from what counts", async () => {
    const screen = await show(planVillage(bundle, createSampleVillage(bundle, 14)).rush);
    const apart = screen.getByRole("region", { name: "Doesn't count towards the score" });
    await expect.element(apart.getByRole("meter", { name: "Walls" })).toBeVisible();
    await expect.element(apart.getByRole("meter", { name: "Equipment" })).toBeVisible();
    expect(apart.getByRole("meter").elements()).toHaveLength(2);
    await expect.element(screen.getByRole("meter", { name: "Buildings" })).toBeVisible();
  });

  it("leaves them out for a profile, which doesn't measure them", async () => {
    const screen = await show(profileRush(bundle, { townHallLevel: 14, units: [] }));
    await expect.element(screen.getByRole("meter", { name: "Heroes" })).toBeVisible();
    await expect.element(screen.getByText(/Doesn't count/)).not.toBeInTheDocument();
  });
});
