'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';

export function DepartmentAccessGuard({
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
    } else if (user.role !== 'DEPARTMENT') {
      router.replace('/dashboard');
    }
  }, [isLoading, pathname, router, user]);

  if (isLoading || !user || user.role !== 'DEPARTMENT') {
    return <PageLoadingSkeleton label="Verifying department access" />;
  }

  return children;
}
