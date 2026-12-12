"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ErrorState, AccessDeniedState } from "@/components/ui/StateMessage";
import { FullPageLoader } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { roleHome } from "@/lib/roles";
import type { Role } from "@/types/auth.types";

/**
 * Hides a section from people who are not logged in or have the wrong role.
 * THIS IS A USABILITY GUARD ONLY. Anyone can bypass client code, so every API
 * endpoint re-checks the session and role on the server (backend stays authoritative).
 */
export function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { status, user, error, loggedOut, refresh } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (status === "unauthenticated") {
      const here = search ? `${pathname}?${search}` : pathname;
      router.replace(loggedOut ? "/login" : `/login?next=${encodeURIComponent(here)}`);
    }
  }, [status, loggedOut, pathname, search, router]);

  if (status === "loading") return <FullPageLoader label="Checking your session…" />;
  if (status === "error") {
    return <ErrorState message={error ?? undefined} onRetry={() => void refresh()} />;
  }
  if (status === "unauthenticated" || !user) return <FullPageLoader label="Redirecting to login…" />;
  if (!roles.includes(user.role)) {
    // Keep the navbar so the person can still go home or log out.
    return (
      <AppShell>
        <AccessDeniedState homeHref={roleHome(user.role)} />
      </AppShell>
    );
  }
  return <>{children}</>;
}