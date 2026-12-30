"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import {
  getFriendlySupabaseErrorMessage,
  getSupabaseClient,
  getAppOrigin,
  getOAuthRedirectTo,
  GOOGLE_SIGNIN_SCOPES,
  verifyPassword,
} from "./supabase";
import { useShallow } from "zustand/react/shallow";
import { useApp } from "./store-supabase";
import { getSyncEngine } from "./sync-engine";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (
    email: string,
    password: string,
    metadata?: { name?: string }
  ) => Promise<{ requiresEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  /** Requires the current password; throws with a user-facing message. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Actions only. Subscribing to the whole store re-rendered this provider, and
  // with it every useAuth() consumer, on every store change.
  const { setUser: setStoreUser, loadAll, clearAll } = useApp(
    useShallow((s) => ({ setUser: s.setUser, loadAll: s.loadAll, clearAll: s.clearAll }))
  );

  useEffect(() => {
    let supabase;
    try {
      supabase = getSupabaseClient();
    } catch (error) {
      console.error("Failed to initialize Supabase", error);
      setLoading(false);
      return;
    }

    const isSharePage =
      typeof window !== "undefined" && window.location.pathname.startsWith("/share");

    // Check initial session - fast check first
    supabase.auth.getSession().then(({ data: { session } }) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      
      if (currentUser) {
        // Before anything can flush: the offline queue only replays under the
        // account that wrote it, and parks another account's work.
        getSyncEngine().setOwner(currentUser.id);
        setStoreUser({ 
          name: currentUser.user_metadata?.name || currentUser.email?.split('@')[0] || "User",
          email: currentUser.email 
        });
        // Public share pages must not pull the private workspace.
        if (!isSharePage) {
          loadAll();
        }
      }
      
      setLoading(false);
    }).catch((error) => {
      setLoading(false);
      console.error("Failed to restore session", error);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        getSyncEngine().setOwner(session.user.id);
        setStoreUser({
          name: session.user.user_metadata?.name || session.user.email?.split('@')[0] || "User",
          email: session.user.email
        });
        // Only full-reload on real sign-in / account changes. TOKEN_REFRESHED is a
        // background JWT rotation (~hourly) — no app data changed, so skip the reload.
        // Also skip on the public share viewer.
        const sharePage =
          typeof window !== "undefined" && window.location.pathname.startsWith("/share");
        if (
          !sharePage &&
          (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "INITIAL_SESSION")
        ) {
          loadAll();
        }
      } else {
        getSyncEngine().setOwner(null);
        setStoreUser(null);
        clearAll();
      }
    });

    return () => subscription.unsubscribe();
  }, [setStoreUser, loadAll, clearAll]);

  const signIn = async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signInWithGoogle = async () => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: getOAuthRedirectTo(),
        // Login only. Calendar uses a separate unverified client and is parked.
        scopes: GOOGLE_SIGNIN_SCOPES,
      },
    });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, metadata?: { name?: string }) => {
    const supabase = getSupabaseClient();
    let result;
    try {
      result = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          // Redirect to auth/callback after email confirmation (if enabled in Supabase)
          emailRedirectTo: `${getAppOrigin()}/auth/callback`,
        }
      });
    } catch (error) {
      throw new Error(getFriendlySupabaseErrorMessage(error));
    }
    const { data, error } = result;
    if (error) throw error;
    return { requiresEmailConfirmation: !data.session };
  };

  const signOut = async () => {
    const supabase = getSupabaseClient();
    // Push a preference edit still inside its debounce window while the token
    // is valid. Sign-out resets preferences, so it would otherwise be lost.
    await useApp.getState().flushPreferences();
    // Sign-out clears local preferences. A failed flush would otherwise drop
    // the edit with no retry left on this device.
    if (useApp.getState().preferencesDirty) {
      throw new Error("Could not save settings. Try signing out again.");
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const email = user?.email;
    if (!email) throw new Error("Please sign in to continue");
    // Without this, anyone at an unlocked, signed-in window could set a new
    // password and lock the owner out.
    if (!(await verifyPassword(email, currentPassword))) {
      throw new Error("Current password is incorrect.");
    }
    const { error } = await getSupabaseClient().auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, signIn, signInWithGoogle, signUp, signOut, changePassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
