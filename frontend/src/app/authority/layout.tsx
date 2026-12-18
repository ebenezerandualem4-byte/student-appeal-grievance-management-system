import { AuthorityAccessGuard } from '@/components/authority/AuthorityAccessGuard';

export default function AuthorityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthorityAccessGuard>{children}</AuthorityAccessGuard>;
}
