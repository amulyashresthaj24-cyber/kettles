import { describe, expect, it } from "vitest";
import { pathAfterAuth } from "./post-auth";
import type { UserProfile } from "./types";

const profile = (onboardingCompleted: boolean): UserProfile => ({
  userId: "user-1",
  onboardingCompleted,
});

describe("pathAfterAuth", () => {
  it("keeps a signed-in user on the dashboard when the profile read failed", () => {
    expect(pathAfterAuth(null, false)).toBe("/dashboard");
  });

  it("sends a first-time account to onboarding", () => {
    expect(pathAfterAuth(null, true)).toBe("/onboarding");
    expect(pathAfterAuth(profile(false), true)).toBe("/onboarding");
  });

  it("sends a finished account to the dashboard", () => {
    expect(pathAfterAuth(profile(true), true)).toBe("/dashboard");
  });
});
