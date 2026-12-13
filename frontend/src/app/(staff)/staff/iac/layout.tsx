import { RequireRole } from "@/components/auth/RequireRole";

export default function IacLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={["INITIAL_APPEAL_COMMITTEE"]}>
      {children}
    </RequireRole>
  );
}
