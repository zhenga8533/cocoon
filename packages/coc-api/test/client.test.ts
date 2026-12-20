import { describe, expect, it, vi } from "vitest";
import { CocApiError, createCocClient } from "../src/client";

const player = {
  tag: "#2PP",
  name: "Chief",
  expLevel: 200,
  townHallLevel: 16,
  trophies: 5000,
  bestTrophies: 5500,
  heroes: [
    {
      name: "Barbarian King",
      level: 90,
      maxLevel: 95,
      village: "home",
      equipment: [{ name: "Giant Gauntlet", level: 18, maxLevel: 27, village: "home" }],
    },
  ],
  achievements: [{ name: "Sweet Victory!", stars: 3, value: 5100, target: 1250 }],
  playerHouse: { elements: [] },
};

const respond = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("createCocClient", () => {
  it("requests the encoded tag with the bearer token and parses the player", async () => {
    const fetch = respond(200, player);
    const client = createCocClient({ baseUrl: "https://example.test/v1/", token: "t", fetch });

    const result = await client.getPlayer("2pp");

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("https://example.test/v1/players/%232PP");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer t");
    expect(result.heroes[0]?.level).toBe(90);
    expect(result.heroes[0]?.equipment?.[0]?.name).toBe("Giant Gauntlet");
    expect(result.achievements[0]?.stars).toBe(3);
    expect(result.troops).toEqual([]);
    expect(result).not.toHaveProperty("playerHouse");
  });

  it("turns API errors into CocApiError with the reason", async () => {
    const client = createCocClient({
      baseUrl: "https://example.test/v1",
      token: "t",
      fetch: respond(404, { reason: "notFound", message: "Not found" }),
    });
    await expect(client.getPlayer("#2PP")).rejects.toMatchObject({
      status: 404,
      reason: "notFound",
    });
  });

  it("rejects invalid tags without calling the API", async () => {
    const fetch = respond(200, player);
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });
    await expect(client.getPlayer("#NOPE")).rejects.toBeInstanceOf(CocApiError);
    expect(fetch).not.toHaveBeenCalled();
  });
});
