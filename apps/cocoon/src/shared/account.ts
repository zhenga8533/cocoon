/** A signed-in player. Shared by the Worker and the client. */
export interface Account {
  tag: string;
  name: string;
}

/** What `/api/auth/me` and sign-in answer: the account, or null when signed out. */
export interface AccountResponse {
  account: Account | null;
}
