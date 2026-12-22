import { useAuthActions } from "@convex-dev/auth/react";

export function useSignOut(): () => void {
  const { signOut } = useAuthActions();
  return () => void signOut();
}
