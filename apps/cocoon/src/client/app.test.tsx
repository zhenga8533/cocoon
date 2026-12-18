import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { createAppRouter } from "./router";
import { useVillages } from "./villages";

async function renderApp(path = "/") {
  const router = createAppRouter({ initialPath: path });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const screen = await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { screen, router };
}

beforeEach(() => {
  localStorage.clear();
  useVillages.setState({ villages: {}, currentId: null });
});

describe("the app", () => {
  it("plans a sample village end to end", async () => {
    const { screen, router } = await renderApp();
    await expect.element(screen.getByRole("heading", { name: "Plan your village" })).toBeVisible();

    await screen.getByRole("button", { name: "Try it" }).click();
    await expect.element(screen.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
    expect(router.state.location.pathname).toBe("/villages/SAMPLE-TH14");

    // Plan one Town Hall further.
    await screen.getByRole("combobox", { name: "Plan up to" }).click();
    await screen.getByRole("option", { name: "Town Hall 15" }).click();
    const tiles = screen.getByRole("region", { name: "Time to max" });
    await expect.element(tiles.getByText("14 → 15")).toBeVisible();
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.targetTownHall).toBe(15);
  });

  it("lists saved villages on the home page and removes one after confirming", async () => {
    const { screen, router } = await renderApp();
    await screen.getByRole("button", { name: "Try it" }).click();
    await expect.element(screen.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();

    await screen.getByRole("link", { name: "Villages" }).click();
    await expect.element(screen.getByRole("heading", { name: "Your villages" })).toBeVisible();
    await screen.getByRole("link", { name: /Sample Town Hall 14/ }).click();

    await screen.getByRole("button", { name: "Remove" }).click();
    await screen.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect.element(screen.getByRole("heading", { name: "Plan your village" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/");
    expect(useVillages.getState().villages).toEqual({});
  });

  it("says when a village isn't saved in this browser", async () => {
    const { screen } = await renderApp("/villages/NOPE");
    await expect.element(screen.getByRole("heading", { name: "Village not found" })).toBeVisible();
  });

  it("rejects an invalid player tag in the URL", async () => {
    const { screen } = await renderApp("/players/not-a-tag");
    await expect.element(screen.getByText("That isn't a valid player tag.")).toBeVisible();
  });

  it("has a not found page", async () => {
    const { screen } = await renderApp("/nowhere");
    await expect.element(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});
