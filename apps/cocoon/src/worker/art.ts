import { ART_FILE } from "@cocoon/assets";

const EMPTY_MANIFEST = JSON.stringify({ version: 1, icons: {} });
const MANIFEST_CACHE = "public, max-age=300";

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Serves game art from the `ART` R2 bucket at /art/<file>: content-hashed icons, cached for a
 * year, and manifest.json, cached briefly. Without the bucket (or before the first upload) the
 * manifest is empty, so the app quietly shows its placeholder icons instead of logging a 404.
 */
export async function serveArt(request: Request, bucket: R2Bucket | undefined): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const head = request.method === "HEAD";
  const name = new URL(request.url).pathname.slice("/art/".length);
  const isManifest = name === "manifest.json";
  if (!(isManifest || ART_FILE.test(name))) return notFound();

  const cache = caches.default;
  const cacheKey = new Request(new URL(`/art/${name}`, request.url));
  const cached = await cache.match(cacheKey);
  if (cached) return head ? new Response(null, cached) : cached;

  const object = await bucket?.get(name);
  if (!object) {
    if (!isManifest) return notFound();
    return new Response(head ? null : EMPTY_MANIFEST, {
      headers: { "Content-Type": "application/json", "Cache-Control": MANIFEST_CACHE },
    });
  }

  const response = new Response(object.body, {
    headers: {
      "Content-Type": isManifest ? "application/json" : "image/webp",
      "Cache-Control": isManifest ? MANIFEST_CACHE : "public, max-age=31536000, immutable",
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
  await cache.put(cacheKey, response.clone());
  return head ? new Response(null, response) : response;
}
