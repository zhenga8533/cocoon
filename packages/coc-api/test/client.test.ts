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

  it("fetches a clan with its members", async () => {
    const fetch = respond(200, {
      tag: "#YCRRYR8V",
      name: "Rocks",
      clanLevel: 23,
      members: 1,
      warWins: 120,
      memberList: [
        {
          tag: "#899QVV9",
          name: "Chief",
          role: "admin",
          townHallLevel: 14,
          expLevel: 187,
          trophies: 404,
          clanRank: 1,
          previousClanRank: 2,
          donations: 50,
          donationsReceived: 20,
          playerHouse: { elements: [] },
        },
      ],
    });
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });

    const clan = await client.getClan("ycrryr8v");

    expect(fetch.mock.calls[0]?.[0]).toBe("https://example.test/v1/clans/%23YCRRYR8V");
    expect(clan.memberList[0]?.townHallLevel).toBe(14);
    expect(clan.memberList[0]).not.toHaveProperty("playerHouse");
    expect(clan.labels).toEqual([]);
  });

  it("searches clans by name", async () => {
    const fetch = respond(200, {
      items: [{ tag: "#2PP", name: "Rocks", clanLevel: 5, members: 30 }],
      paging: { cursors: {} },
    });
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });

    const clans = await client.searchClans(" Rocks ");

    expect(fetch.mock.calls[0]?.[0]).toBe("https://example.test/v1/clans?name=Rocks&limit=20");
    expect(clans).toHaveLength(1);
    await expect(client.searchClans("ab")).rejects.toMatchObject({ status: 400 });
  });

  it("fetches the current war and the war log", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      String(input).includes("warlog")
        ? Response.json({
            items: [
              {
                result: "win",
                endTime: "20261219T120000.000Z",
                teamSize: 15,
                clan: { tag: "#2PP", name: "Us", stars: 40, destructionPercentage: 90.5 },
                opponent: { tag: "#2PQ", name: "Them", stars: 30, destructionPercentage: 70 },
              },
              {
                result: null,
                endTime: "20261210T120000.000Z",
                teamSize: 15,
                clan: { stars: 20, destructionPercentage: 60 },
                opponent: { stars: 25, destructionPercentage: 65 },
              },
            ],
          })
        : Response.json({
            state: "inWar",
            teamSize: 5,
            attacksPerMember: 2,
            clan: {
              tag: "#2PP",
              members: [{ tag: "#P", name: "A", townhallLevel: 15, mapPosition: 1 }],
            },
          }),
    );
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });

    const war = await client.getCurrentWar("#2PP");
    expect(fetch.mock.calls[0]?.[0]).toBe("https://example.test/v1/clans/%232PP/currentwar");
    expect(war.clan?.members[0]?.attacks).toEqual([]);
    expect(war.clan?.stars).toBe(0);

    const log = await client.getWarLog("2pp", 10);
    expect(fetch.mock.calls[1]?.[0]).toBe("https://example.test/v1/clans/%232PP/warlog?limit=10");
    expect(log[1]?.result).toBeNull();
    expect(await client.getCurrentWar("#2PP").then((w) => w.state)).toBe("inWar");
  });

  it("parses a clan that isn't at war", async () => {
    const client = createCocClient({
      baseUrl: "https://example.test/v1",
      token: "t",
      fetch: respond(200, { state: "notInWar" }),
    });
    expect(await client.getCurrentWar("#2PP")).toEqual({ state: "notInWar" });
  });

  it("fetches a league group and its wars", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      String(input).includes("leaguegroup")
        ? Response.json({
            state: "inWar",
            season: "2026-12",
            clans: [
              {
                tag: "#2PP",
                name: "Us",
                clanLevel: 20,
                badgeUrls: null,
                members: [{ tag: "#P", name: "A", townHallLevel: 16 }],
              },
            ],
            rounds: [{ warTags: ["#2Q8", "#0"] }],
          })
        : Response.json({ state: "warEnded", teamSize: 15, clan: { tag: "#2PP" } }),
    );
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });

    const group = await client.getLeagueGroup("#2PP");
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://example.test/v1/clans/%232PP/currentwar/leaguegroup",
    );
    expect(group.clans[0]?.members[0]?.townHallLevel).toBe(16);
    expect(group.rounds[0]?.warTags).toEqual(["#2Q8", "#0"]);

    const war = await client.getLeagueWar("#2q8");
    expect(fetch.mock.calls[1]?.[0]).toBe("https://example.test/v1/clanwarleagues/wars/%232Q8");
    expect(war.state).toBe("warEnded");
  });

  it("fetches raid weekends without each attack's detail", async () => {
    const district = {
      id: 70000000,
      name: "Capital Peak",
      districtHallLevel: 10,
      destructionPercent: 100,
      stars: 3,
      attackCount: 4,
      totalLooted: 3000,
      attacks: [{ attacker: { tag: "#P", name: "A" }, destructionPercent: 100, stars: 3 }],
    };
    const fetch = respond(200, {
      items: [
        {
          state: "ongoing",
          startTime: "20261218T070000.000Z",
          endTime: "20261221T070000.000Z",
          capitalTotalLoot: 3000,
          raidsCompleted: 0,
          totalAttacks: 4,
          enemyDistrictsDestroyed: 1,
          offensiveReward: 0,
          defensiveReward: 0,
          attackLog: [
            {
              defender: { tag: "#2PQ", name: "Them", level: 8 },
              attackCount: 4,
              districtCount: 7,
              districtsDestroyed: 1,
              districts: [district],
            },
          ],
        },
      ],
    });
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });
    const [season] = await client.getRaidSeasons("#2PP", 5);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://example.test/v1/clans/%232PP/capitalraidseasons?limit=5",
    );
    expect(season?.members).toEqual([]);
    expect(season?.defenseLog).toEqual([]);
    expect(season?.attackLog[0]?.districts[0]).not.toHaveProperty("attacks");
  });
});

describe("verifyToken", () => {
  it("posts the token and accepts only an ok for the same player", async () => {
    const fetch = respond(200, { tag: "#2PP", token: "abc", status: "ok" });
    const client = createCocClient({ baseUrl: "https://example.test/v1", token: "t", fetch });

    expect(await client.verifyToken("#2pp", "abc")).toBe(true);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("https://example.test/v1/players/%232PP/verifytoken");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ token: "abc" });
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("says no to an invalid token or another player's answer", async () => {
    const invalid = respond(200, { tag: "#2PP", token: "abc", status: "invalid" });
    const other = respond(200, { tag: "#9YY", token: "abc", status: "ok" });
    const base = { baseUrl: "https://example.test/v1", token: "t" };
    expect(await createCocClient({ ...base, fetch: invalid }).verifyToken("#2PP", "abc")).toBe(
      false,
    );
    expect(await createCocClient({ ...base, fetch: other }).verifyToken("#2PP", "abc")).toBe(false);
  });
});
