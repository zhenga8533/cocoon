import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { type ClanView, parseClanView } from "./clans/views";
import { Loader } from "./components/Loader";
import { AppShell } from "./pages/AppShell";
import { ErrorPage } from "./pages/ErrorPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { BUILDER_BASE_PARAM, type PlanView, parsePlanView } from "./planner/views";
import { parseToolsSearch, type ToolsSearch } from "./tools/views";

/**
 * Leaves everything `parse` didn't take out of a page's search. The router lays a route's search
 * over the raw one, so a value merely left out would reach the page unchecked.
 */
const only =
  <T extends object>(parse: (search: Record<string, unknown>) => T) =>
  (search: Record<string, unknown>): T => ({
    ...Object.fromEntries(Object.keys(search).map((key) => [key, undefined])),
    ...parse(search),
  });

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFoundPage });

const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: HomePage });

/** A saved village's plan. The slug is its tag without the `#`. */
const villageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/villages/$villageSlug",
  // `?view=` picks the plan's section, the overview needing none; `?village=` the Builder Base.
  validateSearch: only((search): { view?: PlanView; village?: typeof BUILDER_BASE_PARAM } => {
    const view = parsePlanView(search.view);
    return {
      ...(view && view !== "overview" ? { view } : {}),
      ...(search.village === BUILDER_BASE_PARAM ? { village: BUILDER_BASE_PARAM } : {}),
    };
  }),
  // The planner and its controls load with the first visit to a village.
  component: lazyRouteComponent(() => import("./pages/VillagePage"), "VillagePage"),
});

const playersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/players",
  component: lazyRouteComponent(() => import("./pages/PlayerPage"), "PlayerPage"),
});

/** A player's public profile. The tag is in the URL without the `#`. */
const playerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/players/$tag",
  component: lazyRouteComponent(() => import("./pages/PlayerPage"), "PlayerPage"),
});

/** Clan lookup; `?name=` searches clan names. */
const clansRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/clans",
  validateSearch: only((search): { name?: string } => {
    // A name of only digits arrives as a number.
    const name = ["string", "number"].includes(typeof search.name)
      ? String(search.name).trim()
      : "";
    return name ? { name } : {};
  }),
  component: lazyRouteComponent(() => import("./pages/ClanPage"), "ClanPage"),
});

/** A clan's public profile. The tag is in the URL without the `#`. */
const clanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/clans/$tag",
  // `?view=` picks the page's section; the members need none.
  validateSearch: only((search): { view?: ClanView } => {
    const view = parseClanView(search.view);
    return view && view !== "members" ? { view } : {};
  }),
  component: lazyRouteComponent(() => import("./pages/ClanPage"), "ClanPage"),
});

/** Calculators; `?view=` picks one and the rest of the search holds its inputs. */
const toolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools",
  validateSearch: only((search): ToolsSearch => parseToolsSearch(search)),
  component: lazyRouteComponent(() => import("./pages/ToolsPage"), "ToolsPage"),
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  villageRoute,
  playersRoute,
  playerRoute,
  clansRoute,
  clanRoute,
  toolsRoute,
]);

/** The app's router. Tests pass `initialPath` to start there without touching the real URL. */
export function createAppRouter(options: { initialPath?: string } = {}) {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    // A page whose code is still loading shows the loader after a moment, not at once.
    defaultPendingComponent: () => <Loader />,
    defaultPendingMs: 200,
    defaultErrorComponent: ErrorPage,
    ...(options.initialPath
      ? { history: createMemoryHistory({ initialEntries: [options.initialPath] }) }
      : {}),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
