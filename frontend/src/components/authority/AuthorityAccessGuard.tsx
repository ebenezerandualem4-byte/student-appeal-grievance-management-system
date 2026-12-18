'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';

export function AuthorityAccessGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (
      !['COLLEGE', 'ACADEMIC_VICE_PRESIDENT', 'PRESIDENT'].includes(user.role)
    ) {
      router.replace('/dashboard');
    }
  }, [isLoading, pathname, router, user]);

  if (
    isLoading ||
    !user ||
    !['COLLEGE', 'ACADEMIC_VICE_PRESIDENT', 'PRESIDENT'].includes(user.role)
  ) {
    return <PageLoadingSkeleton label="Verifying authority access" />;
  }

  return children;
}
