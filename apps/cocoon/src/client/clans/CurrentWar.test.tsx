import type { ClanWar, WarMember } from "@cocoon/coc-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CurrentWar } from "./CurrentWar";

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

// No clan tags, so the sides render as plain names without router links.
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

function renderWar(size: number) {
  const client = new QueryClient();
  client.setQueryData(["art"], null);
  return render(
    <QueryClientProvider client={client}>
      <CurrentWar war={war(size)} now={0} />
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
});
