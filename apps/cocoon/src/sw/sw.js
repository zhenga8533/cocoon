// Cocoon's service worker, emitted as /sw.js by the build (see vite.config.ts), which fills in
// PRECACHE with the built scripts and styles and VERSION with a hash of them.
//
// - The app's own files are cached when it's installed, so the planner works offline.
// - Pages are fetched fresh and fall back to the cached app shell offline.
// - Game icons are cached as they're shown; they never change under the same name.
// - The last version's files are kept for pages still open on it, which load their code as needed.
// - The API is never cached: lookups need the network.

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const SHELL = "/";
const APP_CACHE = `cocoon-app-${VERSION}`;
const ICON_CACHE = "cocoon-icons";
// Scripts are requested with an Origin header the install didn't send; the files are named by
// their content, so a Vary on it can't make a cached copy wrong.
const MATCH = { ignoreVary: true };

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll([SHELL, ...PRECACHE]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Oldest first, so all but the last are from before the version being replaced.
        const older = keys.filter((key) => key.startsWith("cocoon-app-") && key !== APP_CACHE);
        return Promise.all(older.slice(0, -1).map((key) => caches.delete(key)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(page(request));
  } else if (url.pathname.startsWith("/game/icons/")) {
    event.respondWith(cacheFirst(ICON_CACHE, request));
  } else {
    event.respondWith(fromCacheOrNetwork(request));
  }
});

/** A cached file: this version's, or else the last one's, whose files have other names. */
async function fromCache(request, options = MATCH) {
  const cache = await caches.open(APP_CACHE);
  return (await cache.match(request, options)) ?? caches.match(request, options);
}

/**
 * A page, fresh when online; offline, the shell cached at install, which routes it in the browser.
 * A fresh page is never kept as the shell: after a deploy its scripts wouldn't be cached.
 */
async function page(request) {
  try {
    return await fetch(request);
  } catch {
    const cached = await fromCache(SHELL);
    if (cached) return cached;
    throw new Error("Offline, and the app isn't cached yet.");
  }
}

async function cacheFirst(name, request) {
  const cached = await caches.match(request, MATCH);
  if (cached) return cached;
  const response = await fetch(request);
  // A missing file is answered with the app's page, which mustn't stand in for an icon.
  if (response.ok && response.headers.get("Content-Type")?.startsWith("image/")) {
    const cache = await caches.open(name);
    await cache.put(request, response.clone());
  }
  return response;
}

/** Built files are cached at install; anything else goes to the network, the cache offline. */
async function fromCacheOrNetwork(request) {
  const cached = await fromCache(request);
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch (err) {
    const fallback = await fromCache(request, { ...MATCH, ignoreSearch: true });
    if (fallback) return fallback;
    throw err;
  }
}
