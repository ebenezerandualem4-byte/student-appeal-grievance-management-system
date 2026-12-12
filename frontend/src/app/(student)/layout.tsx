import { Suspense } from "react";
import { RequireRole } from "@/components/auth/RequireRole";
import { AppShell } from "@/components/layout/AppShell";

// The guard is a usability feature. The backend re-checks every request.
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <RequireRole roles={["STUDENT"]}>
        <AppShell>{children}</AppShell>
      </RequireRole>
    </Suspense>
  );
}