'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingScreen } from '@/components/ui/Loading';
import { useAuth } from '@/hooks/useAuth';
import { getDashboardPathForRole } from '@/lib/auth';

export default function HomePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (user) {
      router.replace(getDashboardPathForRole(user.role));
    } else {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  return <LoadingScreen fullPage message="Checking your session..." />;
}
