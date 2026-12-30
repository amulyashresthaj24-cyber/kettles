import type { UserProfile } from "./types";

/**
 * Where a signed-in user should land.
 *
 * A failed profile read must not send an existing account through onboarding:
 * that wizard creates a starter project and task. Only a successful read that
 * shows setup is unfinished goes to `/onboarding`.
 */
export function pathAfterAuth(
  profile: UserProfile | null,
  profileLoaded: boolean
): "/dashboard" | "/onboarding" {
  if (!profileLoaded) return "/dashboard";
  if (profile?.onboardingCompleted) return "/dashboard";
  return "/onboarding";
}
