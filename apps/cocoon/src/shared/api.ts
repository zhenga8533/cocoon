/** Error body every `/api` route returns on failure. Shared by the Worker and the client. */
export type ApiErrorCode =
  | "bad_request"
  | "not_found"
  | "not_configured"
  | "rate_limited"
  | "maintenance"
  | "upstream_error";

export interface ApiError {
  error: ApiErrorCode;
  message: string;
}
