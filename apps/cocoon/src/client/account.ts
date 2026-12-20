import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccountResponse } from "../shared/account";
import { fetchAccount, signIn, signOut } from "./api";

const ACCOUNT_KEY = ["account"] as const;

/** The signed-in player, null when signed out, undefined while unknown. */
export function useAccount() {
  return useQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: fetchAccount,
    staleTime: 5 * 60 * 1000,
    select: (data) => data.account,
  });
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tag, token }: { tag: string; token: string }) => signIn(tag, token),
    onSuccess: (data) => queryClient.setQueryData<AccountResponse>(ACCOUNT_KEY, data),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => queryClient.setQueryData<AccountResponse>(ACCOUNT_KEY, { account: null }),
  });
}
