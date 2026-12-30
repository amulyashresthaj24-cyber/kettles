import { pathAfterAuth } from "./post-auth";
import { useApp } from "./store-supabase";

/** Read the profile, then choose the post-sign-in route. */
export async function resolvePathAfterAuth(): Promise<"/dashboard" | "/onboarding"> {
  const loaded = await useApp.getState().loadProfile();
  const state = useApp.getState();
  return pathAfterAuth(loaded ?? state.profile, state.profileLoaded);
}
