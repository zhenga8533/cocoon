import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { createAppRouter } from "../router";

async function renderApp() {
  const router = createAppRouter({ initialPath: "/tools" });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

/** Answers the account routes like the Worker would, with `token` as the only good token. */
function mockAuth(signedIn = false) {
  let account = signedIn ? { tag: "#899QVV9", name: "Volc" } : null;
  return vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (url === "/api/auth/me") return Response.json({ account });
    if (url === "/api/auth/sign-in") {
      const body = JSON.parse(String(init?.body)) as { tag: string; token: string };
      if (body.token !== "good") {
        return Response.json(
          { error: "invalid_token", message: "That token isn't this player's." },
          { status: 401 },
        );
      }
      account = { tag: body.tag, name: "Volc" };
      return Response.json({ account });
    }
    if (url === "/api/auth/sign-out") {
      account = null;
      return Response.json({ account });
    }
    return new Response("not found", { status: 404 });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("signing in", () => {
  it("checks the token and shows the player once signed in", async () => {
    const fetchSpy = mockAuth();
    const screen = await renderApp();
    await screen.getByRole("button", { name: "Sign in" }).click();
    const dialog = screen.getByRole("dialog", { name: "Sign in" });
    await dialog.getByRole("textbox", { name: "Player tag" }).fill("899qvv9");
    await dialog.getByRole("textbox", { name: "API token" }).fill("bad");
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await expect.element(screen.getByText(/isn't this player's/)).toBeVisible();

    await dialog.getByRole("textbox", { name: "API token" }).fill("good");
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await expect.element(screen.getByRole("button", { name: "Account: Volc" })).toBeVisible();
    const signInCall = fetchSpy.mock.calls.findLast(([url]) => url === "/api/auth/sign-in");
    expect(JSON.parse(String(signInCall?.[1]?.body))).toEqual({ tag: "#899QVV9", token: "good" });
  });

  it("checks the tag before asking", async () => {
    const fetchSpy = mockAuth();
    const screen = await renderApp();
    await screen.getByRole("button", { name: "Sign in" }).click();
    const dialog = screen.getByRole("dialog", { name: "Sign in" });
    await dialog.getByRole("textbox", { name: "Player tag" }).fill("hello");
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await expect.element(screen.getByText(/isn't a valid player tag/)).toBeVisible();
    expect(fetchSpy.mock.calls.some(([url]) => url === "/api/auth/sign-in")).toBe(false);
  });

  it("signs out from the account menu", async () => {
    mockAuth(true);
    const screen = await renderApp();
    await screen.getByRole("button", { name: "Account: Volc" }).click();
    await expect.element(screen.getByRole("menuitem", { name: "Your profile" })).toBeVisible();
    await screen.getByRole("menuitem", { name: "Sign out" }).click();
    await expect.element(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
  });
});
