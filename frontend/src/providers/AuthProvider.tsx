"use client";

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, setUnauthorizedHandler } from "@/lib/apiClient";
import * as authApi from "@/lib/authApi";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import type { LoginInput, RegisterInput, SessionUser } from "@/types/auth.types";

// The browser never holds a token: the server keeps the session in an HTTP-only cookie.
// This provider only remembers WHO is logged in (from GET /auth/me) so the UI can adapt.
// It is a convenience, not a security control. Every API call is authorized by the backend.

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

export interface AuthContextValue {
  status: AuthStatus;
  user: SessionUser | null;
  /** Message when the session check itself failed (server or network down). */
  error: string | null;
  /** True after the person chose to log out (so guards send them to a clean /login, without ?next=). */
  loggedOut: boolean;
  login: (input: LoginInput) => Promise<SessionUser>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loggedOut, setLoggedOut] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const statusRef = useRef<AuthStatus>("loading");

  const apply = useCallback((next: AuthStatus, nextUser: SessionUser | null, message: string | null = null) => {
    statusRef.current = next;
    setStatus(next);
    setUser(nextUser);
    setError(message);
  }, []);

  const refresh = useCallback(async () => {
    apply("loading", null);
    try {
      apply("authenticated", await authApi.getMe());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) apply("unauthenticated", null);
      else apply("error", null, e instanceof Error ? e.message : "Could not check your session.");
    }
  }, [apply]);

  // Who am I? (runs once when the app opens, so a page reload keeps you logged in)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Any later API call that answers 401 while we think we are logged in = the session ended.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (statusRef.current === "authenticated") setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const loggedIn = await authApi.login(input);
      setLoggedOut(false);
      apply("authenticated", loggedIn);
      return loggedIn;
    },
    [apply],
  );

  const register = useCallback((input: RegisterInput) => authApi.register(input), []);

  const logout = useCallback(async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await authApi.logout();
    } catch (e) {
      // 401 = the session was already gone, which is what we wanted anyway.
      if (!(e instanceof ApiError && e.status === 401)) {
        // Do not pretend we logged out: the cookie may still be valid on the server.
        setLogoutError(e instanceof Error ? e.message : "Could not log out.");
        setLoggingOut(false);
        return;
      }
    }
    setLoggingOut(false);
    setSessionExpired(false);
    setLoggedOut(true);
    apply("unauthenticated", null);
    router.replace("/login");
  }, [apply, router]);

  const goToLogin = useCallback(() => {
    setSessionExpired(false);
    apply("unauthenticated", null);
    // Read at click time: usePathname() here would force the whole app to render dynamically.
    const here = window.location.pathname + window.location.search;
    router.replace(`/login?next=${encodeURIComponent(here)}`);
  }, [apply, router]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, loggedOut, login, register, logout, refresh }),
    [status, user, error, loggedOut, login, register, logout, refresh],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}

      <Modal
        open={sessionExpired}
        dismissible={false}
        title="Your session has ended"
        actions={<Button onClick={goToLogin}>Log in again</Button>}
      >
        For your security you were logged out. Log in again to continue where you left off.
      </Modal>

      <Modal
        open={logoutError !== null}
        onClose={() => setLogoutError(null)}
        title="Could not log out"
        actions={
          <>
            <Button variant="ghost" onClick={() => setLogoutError(null)}>
              Stay logged in
            </Button>
            <Button onClick={() => void logout()} disabled={loggingOut}>
              {loggingOut && <Spinner />} Try again
            </Button>
          </>
        }
      >
        {logoutError} You are still logged in.
      </Modal>
    </AuthContext.Provider>
  );
}