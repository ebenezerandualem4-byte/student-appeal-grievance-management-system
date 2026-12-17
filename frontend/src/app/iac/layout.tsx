import { IacAccessGuard } from '@/components/iac/IacAccessGuard';

export default function IacLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <IacAccessGuard>{children}</IacAccessGuard>;
}
