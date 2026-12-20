/** Error body every `/api` route returns on failure. Shared by the Worker and the client. */
export type ApiErrorCode =
  | "bad_request"
  | "not_found"
  /** The data exists but its owner keeps it private, like a clan's war log. */
  | "private"
  | "not_configured"
  | "rate_limited"
  | "maintenance"
  | "upstream_error"
  /** The request needs a signed-in player. */
  | "unauthorized"
  /** The request came from another site. */
  | "forbidden"
  /** The API token doesn't belong to the player. */
  | "invalid_token";

export interface ApiError {
  error: ApiErrorCode;
  message: string;
}
