import { StudentShell } from "@/components/layout/StudentShell";

// TODO: role guard (student only) once authentication is connected.
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}