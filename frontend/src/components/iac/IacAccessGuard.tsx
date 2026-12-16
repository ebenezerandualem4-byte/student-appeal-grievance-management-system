'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';

export function IacAccessGuard({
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
    } else if (user.role !== 'INITIAL_APPEAL_COMMITTEE') {
      router.replace('/dashboard');
    }
  }, [isLoading, pathname, router, user]);

  if (isLoading || !user || user.role !== 'INITIAL_APPEAL_COMMITTEE') {
    return <PageLoadingSkeleton label="Verifying committee access" />;
  }

  return children;
}
