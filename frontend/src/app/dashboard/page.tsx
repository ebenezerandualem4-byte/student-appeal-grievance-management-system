'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock3,
  FolderKanban,
  FilePlus2,
  Inbox,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, DashboardCasesSkeleton, PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getRoleDisplayName } from '@/lib/auth';
import { listStudentCases } from '@/lib/cases';
import type { CaseListItem } from '@/types/case';

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [studentCases, setStudentCases] = useState<CaseListItem[]>([]);
  const [isCasesLoading, setIsCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [caseLoadAttempt, setCaseLoadAttempt] = useState(0);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    } else if (!isLoading && user?.role === 'INITIAL_APPEAL_COMMITTEE') {
      router.replace('/iac');
    } else if (!isLoading && user?.role === 'DEPARTMENT') {
      router.replace('/department');
    } else if (
      !isLoading &&
      ['COLLEGE', 'ACADEMIC_VICE_PRESIDENT', 'PRESIDENT'].includes(user?.role ?? '')
    ) {
      router.replace('/authority');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || user.role !== 'STUDENT') return;

    let isCurrent = true;
    setIsCasesLoading(true);
    setCasesError(null);

    void listStudentCases(1, 100)
      .then((result) => {
        if (isCurrent) setStudentCases(result.items);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setCasesError(
          getUserFacingApiError(error, 'Your cases could not be loaded. Please try again.'),
        );
      })
      .finally(() => {
        if (isCurrent) setIsCasesLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [caseLoadAttempt, user]);

  if (isLoading || !user || user.role === 'INITIAL_APPEAL_COMMITTEE') {
    return <PageLoadingSkeleton label="Verifying your session" />;
  }

  const roleLabel = getRoleDisplayName(user.role);
  const submittedCount = studentCases.filter((item) => item.currentStatus === 'SUBMITTED').length;
  const pendingCount = studentCases.filter((item) =>
    !['SUBMITTED', 'COURT_OUTCOME_RECORDED', 'RESOLVED_CLOSED'].includes(item.currentStatus),
  ).length;
  const resolvedCount = studentCases.filter((item) =>
    item.currentStatus === 'COURT_OUTCOME_RECORDED',
  ).length;
  const closedCount = studentCases.filter((item) =>
    item.currentStatus === 'RESOLVED_CLOSED',
  ).length;

  return (
    <PageContainer
      title={`Welcome, ${user.fullName}`}
      description={`Signed in as ${roleLabel} (${user.email})`}
    >
      {user.role === 'STUDENT' ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <div className="col-span-2 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs transition-all duration-200 hover:border-brand-500 sm:p-5 lg:col-span-1">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 sm:h-10 sm:w-10">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-xs font-medium uppercase tracking-wider text-slate-500">Active Role</p>
              <p className="mt-1 font-display text-sm font-bold text-slate-900 sm:text-base">{roleLabel}</p>
              <p className="mt-2 truncate text-xs text-slate-500" title={`${user.accountStatus}${user.studentIdNumber ? ` · ${user.studentIdNumber}` : ''}`}>
                {user.accountStatus}{user.studentIdNumber ? ` · ${user.studentIdNumber}` : ''}
              </p>
            </div>

            {[
              { label: 'Submitted', count: submittedCount, icon: Inbox, iconClass: 'text-brand-700 bg-brand-50' },
              { label: 'Pending', count: pendingCount, icon: Clock3, iconClass: 'text-amber-700 bg-amber-50' },
              { label: 'Resolved', count: resolvedCount, icon: CheckCircle2, iconClass: 'text-emerald-700 bg-emerald-50' },
              { label: 'Closed', count: closedCount, icon: FolderKanban, iconClass: 'text-slate-700 bg-slate-100' },
            ].map(({ label, count, icon: Icon, iconClass }) => (
              <div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs transition-all duration-200 hover:border-brand-500 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
                    <p className="mt-2 font-display text-3xl font-bold leading-none text-slate-900">{count}</p>
                  </div>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${iconClass}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            ))}
          </div>

          <Link
            href="/cases/new"
            className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs transition-all duration-200 hover:border-brand-500 hover:bg-brand-50/30 sm:p-5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--status-success-bg)] text-[var(--status-success-fg)]">
              <FilePlus2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-slate-900">Submit New Appeal</p>
              <p className="mt-0.5 text-xs text-slate-500">File a formal academic appeal or grievance</p>
            </div>
          </Link>

          <section className="mt-8" aria-labelledby="recent-cases-heading">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="recent-cases-heading" className="font-display text-xl font-bold text-slate-900">Recent Cases</h2>
              <Link href="/cases" className="text-sm font-semibold text-brand-700 hover:text-brand-800">View all cases</Link>
            </div>

            {isCasesLoading ? (
              <DashboardCasesSkeleton />
            ) : casesError ? (
              <Alert variant="error" title="Unable to load cases">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{casesError}</span>
                  <button type="button" onClick={() => setCaseLoadAttempt((attempt) => attempt + 1)} className="font-semibold underline">Retry</button>
                </div>
              </Alert>
            ) : studentCases.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
                <Inbox className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-800">No cases submitted yet</p>
                <p className="mt-1 text-sm text-slate-500">Submit an appeal or grievance to start tracking it.</p>
                <Link href="/cases/new" className="mt-4 inline-block text-sm font-semibold text-brand-700">Submit a new appeal</Link>
              </div>
            ) : (
              <div className="grid gap-3">
                {studentCases.slice(0, 5).map((item) => (
                  <Link
                    key={item.id}
                    href={`/cases/${item.id}`}
                    className="grid gap-3 rounded-xl border border-slate-200 bg-surface p-4 transition-colors hover:border-brand-300 sm:grid-cols-[1fr_auto] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-700">{item.caseNumber}</p>
                      <p className="mt-1 truncate font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.category.name} · {item.department.name} · Submitted {formatDate(item.submissionDate)}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                        {formatStatus(item.currentStatus)}
                      </span>
                      <p className="mt-1 text-xs text-slate-500">Updated {formatDate(item.updatedAt)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-surface p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Active Role</p>
                <p className="font-display text-base font-semibold text-slate-900">{roleLabel}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Account status: <span className="font-semibold text-emerald-700">{user.accountStatus}</span>
              {user.studentIdNumber ? ` · ID: ${user.studentIdNumber}` : ''}
            </p>
          </div>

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

          {user.role !== 'SYSTEM_ADMIN' && (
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
      )}

    </PageContainer>
  );
}
