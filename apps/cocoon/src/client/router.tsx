import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { Loader } from "./components/Loader";
import { AppShell } from "./pages/AppShell";
import { ErrorPage } from "./pages/ErrorPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { type PlanView, parsePlanView } from "./planner/views";

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFoundPage });

const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: HomePage });

/** A saved village's plan. The slug is its tag without the `#`. */
const villageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/villages/$villageSlug",
  // `?view=` picks the plan's section; the overview needs none.
  validateSearch: (search: { view?: unknown }): { view?: PlanView } => {
    const view = parsePlanView(search.view);
    return view && view !== "overview" ? { view } : {};
  },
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

const routeTree = rootRoute.addChildren([homeRoute, villageRoute, playersRoute, playerRoute]);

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
