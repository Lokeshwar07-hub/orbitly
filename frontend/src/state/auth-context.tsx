import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, authApi, type User } from "../api/client";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";
type AuthContextValue = {
  user: User | null;
  status: AuthStatus;
  error: string | null;
  clearError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  const initialize = useCallback(async () => {
    try {
      const current = await authApi.initialize();
      setUser(current);
      setStatus("authenticated");
    } catch (cause) {
      setUser(null);
      setStatus("unauthenticated");
      if (!(cause instanceof ApiError) || cause.status !== 401) setError(cause instanceof Error ? cause.message : "Unable to check your session.");
    }
  }, []);

  useEffect(() => { void initialize(); }, [initialize]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const signedIn = await authApi.login({ email, password });
    setUser(signedIn);
    setStatus("authenticated");
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    setError(null);
    await authApi.register({ name, email, password });
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    await authApi.logout();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    status,
    error,
    clearError: () => setError(null),
    signIn,
    signUp,
    signOut,
    refreshUser: initialize,
  }), [user, status, error, signIn, signUp, signOut, initialize]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider.");
  return value;
}
