import { CocApiError } from "@cocoon/coc-api";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { ApiError, ApiErrorCode } from "../shared/api";

/** An `/api` error response in the shared `ApiError` shape. */
export const fail = (error: ApiErrorCode, message: string, status: ContentfulStatusCode) =>
  Response.json({ error, message } satisfies ApiError, { status });

/** Turns a failed Clash of Clans API call into the matching `/api` error. */
export function upstreamFailure(
  err: unknown,
  path: string,
  notFound: string,
  accessDenied?: string,
): Response {
  if (err instanceof CocApiError) {
    // A bad key or IP answers "accessDenied.invalidIp"; only plain "accessDenied" means private.
    if (err.status === 403 && accessDenied && err.reason === "accessDenied") {
      return fail("private", accessDenied, 403);
    }
    if (err.status === 404) return fail("not_found", notFound, 404);
    if (err.status === 429) return fail("rate_limited", "Too many lookups; try again soon.", 503);
    if (err.status === 503) return fail("maintenance", "Clash of Clans is in maintenance.", 503);
  }
  if (err instanceof ZodError) {
    console.error("Unexpected response shape", path, err.issues);
  } else {
    console.error("Lookup failed", path, err);
  }
  return fail("upstream_error", "The Clash of Clans API couldn't be reached.", 502);
}
