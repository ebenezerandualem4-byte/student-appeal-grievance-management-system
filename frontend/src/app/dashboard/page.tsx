'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FilePlus2,
  FolderKanban,
  ShieldCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, LoadingScreen } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getRoleDisplayName } from '@/lib/auth';

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return <LoadingScreen fullPage message="Verifying your session..." />;
  }

  const roleLabel = getRoleDisplayName(user.role);

  return (
    <PageContainer
      title={`Welcome, ${user.fullName}`}
      description={`Signed in as ${roleLabel} (${user.email})`}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-surface p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Active Role
              </p>
              <p className="font-display text-base font-semibold text-slate-900">
                {roleLabel}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Account status:{' '}
            <span className="font-semibold text-emerald-700">
              {user.accountStatus}
            </span>
            {user.studentIdNumber ? ` · ID: ${user.studentIdNumber}` : ''}
          </p>
        </div>

        {user.role === 'STUDENT' && (
          <>
            <Link
              href="/cases/new"
              className="group rounded-xl border border-slate-200 bg-surface p-5 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50/30"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--status-success-bg)] text-[var(--status-success-fg)]">
                  <FilePlus2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-base font-semibold text-slate-900 group-hover:text-brand-700">
                    Submit New Appeal
                  </p>
                  <p className="text-xs text-slate-500">
                    File a formal academic appeal or grievance
                  </p>
                </div>
              </div>
            </Link>

            <Link
              href="/profile"
              className="group rounded-xl border border-slate-200 bg-surface p-5 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50/30"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <UserCircle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-base font-semibold text-slate-900 group-hover:text-brand-700">
                    My Profile
                  </p>
                  <p className="text-xs text-slate-500">
                    Review your student details and department
                  </p>
                </div>
              </div>
            </Link>
          </>
        )}

        {user.role === 'SYSTEM_ADMIN' && (
          <Link
            href="/users"
            className="group rounded-xl border border-slate-200 bg-surface p-5 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50/30"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-base font-semibold text-slate-900 group-hover:text-brand-700">
                  Manage Users &amp; Roles
                </p>
                <p className="text-xs text-slate-500">
                  Create and manage authority accounts
                </p>
              </div>
            </div>
          </Link>
        )}

        {user.role !== 'STUDENT' && user.role !== 'SYSTEM_ADMIN' && (
          <div className="rounded-xl border border-slate-200 bg-surface p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                <FolderKanban className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-base font-semibold text-slate-900">
                  Review Queue
                </p>
                <p className="text-xs text-slate-500">
                  Cases assigned to {roleLabel}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <Alert variant="info" title="Session Active" className="mt-6">
        Your session is authenticated via HTTP-only cookies and verified with
        the backend API.
      </Alert>
    </PageContainer>
  );
}
