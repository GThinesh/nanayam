import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, api, onUnauthorized, type Me } from "../api/client";

export type AuthState =
  | { status: "loading" }
  | { status: "setup" }
  | { status: "anonymous" }
  | { status: "authenticated"; me: Me };

interface AuthContextValue {
  state: AuthState;
  login: (password: string) => Promise<void>;
  setup: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const status = await api.auth.status(signal);
      if (signal?.aborted) return;
      if (!status.setupComplete) {
        setState({ status: "setup" });
        return;
      }
      try {
        const me = await api.auth.me(signal);
        if (signal?.aborted) return;
        setState({ status: "authenticated", me });
      } catch (error) {
        if (signal?.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          setState({ status: "anonymous" });
          return;
        }
        setState({ status: "anonymous" });
      }
    } catch {
      if (signal?.aborted) return;
      setState({ status: "anonymous" });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    onUnauthorized(() => setState({ status: "anonymous" }));
    return () => onUnauthorized(null);
  }, []);

  const refresh = useCallback(async () => {
    setState({ status: "loading" });
    await load();
  }, [load]);

  const login = useCallback(async (password: string) => {
    await api.auth.login(password);
    const me = await api.auth.me();
    setState({ status: "authenticated", me });
  }, []);

  const setup = useCallback(async (password: string) => {
    await api.auth.setup(password);
    const me = await api.auth.me();
    setState({ status: "authenticated", me });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      setState({ status: "anonymous" });
    }
  }, []);

  const value = useMemo(
    () => ({ state, login, setup, logout, refresh }),
    [state, login, setup, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
