import type { ClanWar, WarMember } from "@cocoon/coc-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CurrentWar } from "./CurrentWar";
import { planText, starsBand } from "./WarPlan";

const member = (i: number, attacked: boolean): WarMember => ({
  tag: `#M${i}`,
  name: `Member ${i}`,
  townhallLevel: 15,
  mapPosition: i,
  opponentAttacks: 0,
  attacks: attacked
    ? [
        {
          attackerTag: `#M${i}`,
          defenderTag: `#E${i}`,
          stars: 2,
          destructionPercentage: 80,
          order: i,
        },
      ]
    : [],
});

function war(size: number): ClanWar {
  const side = (prefix: string) => ({
    name: prefix,
    attacks: 0,
    stars: 0,
    destructionPercentage: 0,
    members: Array.from({ length: size }, (_, i) => member(i + 1, i % 4 === 0)),
  });
  return {
    state: "inWar",
    teamSize: size,
    attacksPerMember: 2,
    clan: side("Us"),
    opponent: side("Them"),
  };
}

function renderWar(size: number, state = "inWar") {
  const client = new QueryClient();
  client.setQueryData(["art"], null);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <CurrentWar war={{ ...war(size), state }} now={0} />,
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <QueryClientProvider client={client}>
      {/* A router of its own, not the app's registered one. */}
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

describe("CurrentWar", () => {
  it("lists everyone with attacks left in a small war", async () => {
    const screen = await renderWar(5);
    await expect
      .element(
        screen.getByText(
          "Attacks left: Member 1, Member 2 ×2, Member 3 ×2, Member 4 ×2, Member 5",
          { exact: false },
        ),
      )
      .toBeVisible();
    expect(screen.getByRole("button", { name: /more/ }).elements()).toHaveLength(0);
  });

  it("keeps a big war's list short until asked for in full", async () => {
    const screen = await renderWar(40);
    // 40 members with 80 attacks; every fourth has made one, so 70 are left across all 40.
    const list = screen.getByText(/^Attacks left \(70\)/).element().parentElement as HTMLElement;
    expect(list.textContent).toContain("Member 12 ×2");
    expect(list.textContent).not.toContain("Member 13");
    await screen.getByRole("button", { name: "and 28 more" }).click();
    await expect.poll(() => list.textContent).toContain("Member 40 ×2");
    await screen.getByRole("button", { name: "show fewer" }).click();
    await expect.poll(() => list.textContent).not.toContain("Member 40");
  });

  it("links the opponent's bases, not ours, to what attacking them pays", async () => {
    const screen = await renderWar(5);
    const links = screen.getByRole("link", { name: "War loot for Town Hall 15" });
    await expect.poll(() => links.elements().length).toBe(5);
    const theirs = screen.getByRole("region", { name: "Them lineup" }).element();
    for (const link of links.elements()) {
      expect(theirs.contains(link)).toBe(true);
      expect(link.getAttribute("href")).toBe("/tools?view=loot&war=15");
    }
  });

  it("suggests next attacks, folded away until opened", async () => {
    const screen = await renderWar(5);
    const toggle = screen.getByRole("button", { name: /Next attacks/ });
    await expect.poll(() => toggle.element().textContent).toContain("5 suggested");
    await toggle.click();
    const list = screen.getByRole("list", { name: "Suggested attacks" });
    await expect.element(list).toBeVisible();
    // Even Town Halls on both sides: everyone takes their mirror.
    const rows = list.getByRole("listitem").elements();
    expect(rows).toHaveLength(5);
    expect(rows[1]?.textContent).toContain("Member 2 TH15→ attacks #2 Member 2 TH15");
    await expect.element(screen.getByRole("button", { name: "Copy plan" })).toBeVisible();
  });

  it("isn't offered once the war is over", async () => {
    const screen = await renderWar(5, "warEnded");
    await expect.element(screen.getByText("War drawn")).toBeVisible();
    expect(screen.getByRole("button", { name: /Next attacks/ }).elements()).toHaveLength(0);
  });
});

describe("the war plan", () => {
  it("reads as chat lines", () => {
    const attacker = { tag: "#A", name: "Ann", townhallLevel: 16, mapPosition: 1, attacks: [] };
    const target = { tag: "#B", name: "Bob", townhallLevel: 15, mapPosition: 3, stars: 0 };
    expect(
      planText(
        [{ attacker, target, expected: 2.9, gain: 2.9 }],
        [{ name: "Cat" }, { name: "Dan" }],
      ),
    ).toBe("Next attacks\n1. Ann → #3\nClean-up: Cat, Dan");
  });

  it("puts expected stars in rough bands", () => {
    expect([3, 2.9, 2.4, 1.6, 1].map(starsBand)).toEqual([
      "3★ likely",
      "3★ likely",
      "2–3★",
      "about 2★",
      "1–2★",
    ]);
  });
});
