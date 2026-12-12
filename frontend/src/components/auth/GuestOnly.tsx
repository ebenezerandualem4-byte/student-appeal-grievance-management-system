"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FullPageLoader } from "@/components/ui/Spinner";
import { ErrorState } from "@/components/ui/StateMessage";
import { useAuth } from "@/hooks/useAuth";
import { postLoginPath } from "@/lib/roles";

/**
 * Login/register are for visitors. Someone already logged in is sent on to their role
 * dashboard (or the safe ?next= page). This is also where a fresh login lands, so the
 * redirect rule lives in one place.
 */
export function GuestOnly({ children }: { children: React.ReactNode }) {
  const { status, user, error, refresh } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next");

  useEffect(() => {
    if (status === "authenticated" && user) router.replace(postLoginPath(user.role, next));
  }, [status, user, next, router]);

  if (status === "loading") return <FullPageLoader label="Checking your session…" />;
  if (status === "error") {
    return <ErrorState message={error ?? undefined} onRetry={() => void refresh()} />;
  }
  if (status === "authenticated") return <FullPageLoader label="Taking you to your dashboard…" />;
  return <>{children}</>;
}