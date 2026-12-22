import { useAuthActions } from "@convex-dev/auth/react";

export function useSignOut(): () => Promise<void> {
  const { signOut } = useAuthActions();
  return async () => { await signOut(); };
}
