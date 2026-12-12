import { Suspense } from "react";
import { RequireRole } from "@/components/auth/RequireRole";
import { AppShell } from "@/components/layout/AppShell";


export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <RequireRole roles={["SYSTEM_ADMIN"]}>
        <AppShell>{children}</AppShell>
      </RequireRole>
    </Suspense>
  );
}