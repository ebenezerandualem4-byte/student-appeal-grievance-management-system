import { DepartmentAccessGuard } from '@/components/department/DepartmentAccessGuard';

export default function DepartmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DepartmentAccessGuard>{children}</DepartmentAccessGuard>;
}
