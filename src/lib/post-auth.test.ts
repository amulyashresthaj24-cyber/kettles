import { describe, expect, it } from "vitest";
import { onboardingDisplayName, pathAfterAuth } from "./post-auth";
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

describe("onboardingDisplayName", () => {
  it("prefers the profile name saved on the first step", () => {
    expect(onboardingDisplayName("ada", "Ada Lovelace", "ada")).toBe("Ada Lovelace");
    expect(onboardingDisplayName("", "Ada Lovelace", "ada")).toBe("Ada Lovelace");
    expect(onboardingDisplayName("", null, "ada")).toBe("ada");
  });

  it("keeps a name the user is still typing", () => {
    expect(onboardingDisplayName("Ada L", "Ada Lovelace", "ada")).toBe("Ada L");
  });
});
