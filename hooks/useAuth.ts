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

    // Race the SDK's persisted-session read with its initial notification.
    // The snapshot is only a local UI bootstrap, never remote authorization.
    // Once any explicit session event wins, a delayed snapshot is discarded.
    let receivedSessionChange = false;
    let receivedInitial = false;
    const initialRead = supabase.auth.getSession();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || (event === "INITIAL_SESSION" && receivedSessionChange)) return;
      if (event === "INITIAL_SESSION") receivedInitial = true;
      if (event !== "INITIAL_SESSION" && (session?.user || event === "SIGNED_OUT")) {
        receivedSessionChange = true;
      }
      if (session?.user) {
        setUser(session.user);
      } else if (event === "SIGNED_OUT" || event === "INITIAL_SESSION") {
        setUser(null);
      }
      setLoading(false);
    });

    void initialRead.then(({ data, error }) => {
      // A missing/failed snapshot never implies logout. Only the event
      // stream decides that. No callback awaits SDK work or re-enters its lock.
      if (!mounted || receivedSessionChange || receivedInitial || error || !data.session?.user) return;
      setUser(data.session.user);
      setLoading(false);
    }).catch(() => { /* INITIAL_SESSION remains authoritative. */ });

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
