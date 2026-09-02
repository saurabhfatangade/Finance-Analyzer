import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";
import { apiClient, getStoredToken, setStoredToken, clearStoredToken } from "@/api/client";
import type { AuthUser, LoginResponse } from "@/types/auth";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // On first load, if a token is already stored, validate it against the
  // server rather than trusting it blindly (it may be stale/expired, or the
  // user may have been deactivated since it was issued).
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    apiClient
      .get<{ user: AuthUser }>("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => {
        clearStoredToken();
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const res = await apiClient.post<LoginResponse>("/auth/login", { email, password });
      setStoredToken(res.data.token);
      setUser(res.data.user);
    } catch (err: any) {
      const message =
        err?.response?.data?.error?.message ??
        "Unable to sign in. Please check your connection and try again.";
      setError(message);
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    clearStoredToken();
    setUser(null);
    apiClient.post("/auth/logout").catch(() => {
      /* best-effort only; token is already cleared client-side */
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, error, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
