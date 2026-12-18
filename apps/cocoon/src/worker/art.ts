import { ART_FILE } from "@cocoon/assets";

/**
 * Serves game art from the `ART` R2 bucket at /art/<file>: content-hashed icons, cached for a
 * year, and manifest.json, cached briefly. Without the bucket every request is a 404, and the app
 * shows its placeholder icons.
 */
export async function serveArt(request: Request, bucket: R2Bucket | undefined): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const name = new URL(request.url).pathname.slice("/art/".length);
  const isManifest = name === "manifest.json";
  if (!bucket || !(isManifest || ART_FILE.test(name))) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const cache = caches.default;
  const cacheKey = new Request(new URL(`/art/${name}`, request.url));
  const cached = await cache.match(cacheKey);
  if (cached) return request.method === "HEAD" ? new Response(null, cached) : cached;

  const object = await bucket.get(name);
  if (!object)
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  const headers = new Headers({
    "Content-Type": isManifest ? "application/json" : "image/webp",
    "Cache-Control": isManifest ? "public, max-age=300" : "public, max-age=31536000, immutable",
    ETag: object.httpEtag,
    "X-Content-Type-Options": "nosniff",
  });
  const response = new Response(object.body, { headers });
  await cache.put(cacheKey, response.clone());
  return request.method === "HEAD" ? new Response(null, response) : response;
}
