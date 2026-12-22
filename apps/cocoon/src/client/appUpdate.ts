import { create } from "zustand";

/** Why the page should be refreshed: a new version is out, or part of this one didn't load. */
export type RefreshReason = "new-version" | "load-failed";

/** What the notice says, if anything. Never acted on by itself: a reload loses unsaved input. */
export const useRefreshNotice = create<{ reason: RefreshReason | null }>(() => ({ reason: null }));

/** How long to leave between checks for a new version when the page comes back into view. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

type UpdatableRegistration = Pick<ServiceWorkerRegistration, "active" | "update">;

/** The part of `navigator.serviceWorker` used here, so tests can stand in for it. */
export interface WorkerContainer extends EventTarget {
  readonly controller: unknown;
  register(url: string): Promise<UpdatableRegistration>;
}

/** The hashed files this page was built from, as its HTML names them. */
export const pageAssets = (doc: Document = document): string[] =>
  [...doc.querySelectorAll("script[src], link[rel=stylesheet][href]")]
    .map((el) => el.getAttribute("src") ?? el.getAttribute("href") ?? "")
    .filter((url) => url.startsWith("/assets/"));

/** The page's HTML in the version the service worker now holds. */
async function currentShell(): Promise<string> {
  const response = await fetch("/");
  if (!response.ok) throw new Error(`Couldn't load the page (${response.status})`);
  return response.text();
}

/**
 * Registers the service worker and says when this page is older than the app: a new worker has
 * taken over and its HTML names other files. A page opened just after a deploy is new already,
 * though its worker is replaced under it, so the change of worker alone isn't enough.
 *
 * An app left open for days makes no navigation that would look for a new worker, so it's also
 * looked for when the page comes back into view. Returns a function that stops all this.
 */
export function watchForUpdates(
  container: WorkerContainer = navigator.serviceWorker,
  { assets = pageAssets(), loadShell = currentShell } = {},
): () => void {
  const stop = new AbortController();
  const { signal } = stop;
  // The first worker taking over a page that had none is an install, not an update.
  let installed = container.controller !== null;
  let registration: UpdatableRegistration | undefined;
  let checkedAt = Date.now();

  async function onWorkerChange() {
    if (!installed) {
      installed = true;
      return;
    }
    const shell = await loadShell().catch(() => "");
    if (signal.aborted) return;
    const outdated = assets.some((url) => !shell.includes(url));
    useRefreshNotice.setState({ reason: outdated ? "new-version" : null });
  }

  function onVisible() {
    if (document.visibilityState !== "visible" || !registration) return;
    if (Date.now() - checkedAt < CHECK_EVERY_MS) return;
    checkedAt = Date.now();
    registration.update().catch(() => {
      // Most likely offline: look again the next time.
      checkedAt = 0;
    });
  }

  container.addEventListener("controllerchange", () => void onWorkerChange(), { signal });
  document.addEventListener("visibilitychange", onVisible, { signal });
  container.register("/sw.js").then(
    (registered) => {
      registration = registered;
      // A forced reload leaves the page without a controller, though the app is installed.
      if (registered.active) installed = true;
    },
    (err) => console.warn("Service worker not registered", err),
  );
  return () => stop.abort();
}

/**
 * Offers a refresh when a part of the app loaded on demand fails to: after a deploy, its file may
 * be gone from both the server and the cache. Vite fires this event for every such import.
 */
export function watchForFailedLoads(): () => void {
  const onError = () => useRefreshNotice.setState({ reason: "load-failed" });
  window.addEventListener("vite:preloadError", onError);
  return () => window.removeEventListener("vite:preloadError", onError);
}
