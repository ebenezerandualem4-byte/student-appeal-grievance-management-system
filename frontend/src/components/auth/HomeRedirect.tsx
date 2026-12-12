"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FullPageLoader } from "@/components/ui/Spinner";
import { ErrorState } from "@/components/ui/StateMessage";
import { useAuth } from "@/hooks/useAuth";
import { roleHome } from "@/lib/roles";

/** "/" sends visitors to the login page and logged-in users to their own dashboard. */
export function HomeRedirect() {
  const { status, user, error, refresh } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    if (status === "authenticated" && user) router.replace(roleHome(user.role));
  }, [status, user, router]);

  if (status === "error") return <ErrorState message={error ?? undefined} onRetry={() => void refresh()} />;
  return <FullPageLoader />;
}