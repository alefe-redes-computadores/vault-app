"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/client";
import { signIn, signUp, signOut } from "@/lib/supabase/auth";
import type { User } from "@supabase/supabase-js";

function useAuthState() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSyncing] = useState(false);

  useEffect(() => {
    let mounted = true;

    // The SDK already restores persisted storage before INITIAL_SESSION.
    let receivedSessionChange = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || (event === "INITIAL_SESSION" && receivedSessionChange)) return;
      if (event !== "INITIAL_SESSION" && (session?.user || event === "SIGNED_OUT")) {
        receivedSessionChange = true;
      }
      if (session?.user) {
        if (event !== "TOKEN_REFRESHED") {
          setUser(session.user);
        } else {
          const nextUser = session.user;
          setUser((prev) =>
            prev &&
            prev.id === nextUser.id &&
            prev.email === nextUser.email &&
            prev.updated_at === nextUser.updated_at
              ? prev
              : nextUser
          );
        }
      } else if (event === "SIGNED_OUT" || event === "INITIAL_SESSION") {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await signIn(email, password);
    return result.error ? { data: null, error: result.error } : { data: result.data, error: null };
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const result = await signUp(email, password);
    return result.error ? { data: null, error: result.error } : { data: result.data, error: null };
  }, []);

  const logout = useCallback(async () => {
    const { error } = await signOut();
    if (error) throw error;
    setUser(null);
  }, []);

  return useMemo(() => ({ user, loading, isSyncing, login, register, logout }),
    [user, loading, isSyncing, login, register, logout]);
}

type AuthContextValue = ReturnType<typeof useAuthState>;
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthState();
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth precisa estar dentro de AuthProvider.");
  return context;
}
