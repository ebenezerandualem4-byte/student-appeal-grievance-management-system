import { Suspense } from "react";
import { RequireRole } from "@/components/auth/RequireRole";
import { AppShell } from "@/components/layout/AppShell";
import { STAFF_ROLES } from "@/lib/roles";

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <RequireRole roles={STAFF_ROLES}>
        <AppShell>{children}</AppShell>
      </RequireRole>
    </Suspense>
  );
}