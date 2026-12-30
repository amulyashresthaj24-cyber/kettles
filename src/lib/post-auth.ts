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

/**
 * The wizard used to seed the name from account metadata only. A reload after
 * the profile step then showed the old sign-in name, and finishing onboarding
 * wrote that stale value back over the saved profile name.
 */
export function onboardingDisplayName(
  current: string,
  profileName?: string | null,
  metadataName?: string | null
): string {
  const typed = current.trim();
  const profile = (profileName ?? "").trim();
  const meta = (metadataName ?? "").trim();
  if (typed && typed !== meta && typed !== profile) return current;
  return profile || typed || meta;
}
