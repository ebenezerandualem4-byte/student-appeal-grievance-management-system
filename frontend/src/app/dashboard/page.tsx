'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronRight,
  Clock3,
  FilePlus2,
  FolderKanban,
  Inbox,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  DashboardCasesSkeleton,
  PageLoadingSkeleton,
  StatusBadge,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getRoleDisplayName } from '@/lib/auth';
import { formatDate, formatStatus, isPendingStatus } from '@/lib/caseDisplay';
import { listStudentCases } from '@/lib/cases';
import type { CaseListItem } from '@/types/case';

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
  const isStudent = user.role === 'STUDENT';
  const submittedCount = studentCases.filter((item) => item.currentStatus === 'SUBMITTED').length;
  const pendingCount = studentCases.filter((item) => isPendingStatus(item.currentStatus)).length;
  const resolvedCount = studentCases.filter(
    (item) => item.currentStatus === 'COURT_OUTCOME_RECORDED',
  ).length;
  const closedCount = studentCases.filter(
    (item) => item.currentStatus === 'RESOLVED_CLOSED',
  ).length;

  const studentStats = [
    {
      label: 'Submitted',
      count: submittedCount,
      href: '/cases?status=SUBMITTED',
      hint: 'Awaiting screening',
      icon: Inbox,
      iconClass: 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
    },
    {
      label: 'Pending',
      count: pendingCount,
      href: '/cases?group=pending',
      hint: 'In review',
      icon: Clock3,
      iconClass: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
    },
    {
      label: 'Resolved',
      count: resolvedCount,
      href: '/cases?status=COURT_OUTCOME_RECORDED',
      hint: 'Outcome recorded',
      icon: CheckCircle2,
      iconClass: 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
    },
    {
      label: 'Closed',
      count: closedCount,
      href: '/cases?status=RESOLVED_CLOSED',
      hint: 'Finalized records',
      icon: FolderKanban,
      iconClass: 'bg-slate-100 text-slate-700',
    },
  ];

  const subtitle = isStudent
    ? `${roleLabel} · ${user.email}${user.studentIdNumber ? ` · ID: ${user.studentIdNumber}` : ''}`
    : `Signed in as ${roleLabel} (${user.email})`;

  return (
    <PageContainer
      title={`Welcome, ${user.fullName}`}
      description={subtitle}
      actions={
        isStudent ? (
          <Link
            href="/cases/new"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Submit New Appeal
          </Link>
        ) : undefined
      }
    >
      {isStudent ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {studentStats.map(({ label, count, href, hint, icon: Icon, iconClass }) => (
              <Link
                key={label}
                href={href}
                aria-label={`${label}: ${isCasesLoading ? 'loading' : count} cases. View filtered list.`}
                className="group min-w-0 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs transition-all duration-200 hover:border-brand-500 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      {label}
                    </p>
                    {isCasesLoading ? (
                      <div
                        aria-hidden="true"
                        className="mt-2 h-8 w-12 animate-pulse rounded-md bg-slate-200"
                      />
                    ) : (
                      <p className="mt-2 font-display text-3xl font-bold leading-none tabular-nums text-slate-900">
                        {count}
                      </p>
                    )}
                    <p className="mt-2 flex items-center gap-1 text-xs text-slate-500 group-hover:text-brand-700">
                      <span className="truncate">{hint}</span>
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </p>
                  </div>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${iconClass}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>

          <section className="mt-8" aria-labelledby="recent-cases-heading">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="recent-cases-heading"
                className="font-display text-xl font-bold text-slate-900"
              >
                Recent Cases
              </h2>
              <Link
                href="/cases"
                className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                View all cases
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {isCasesLoading ? (
              <DashboardCasesSkeleton />
            ) : casesError ? (
              <Alert variant="error" title="Unable to load cases">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{casesError}</span>
                  <button
                    type="button"
                    onClick={() => setCaseLoadAttempt((attempt) => attempt + 1)}
                    className="font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              </Alert>
            ) : studentCases.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
                <Inbox className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-800">No cases submitted yet</p>
                <p className="mt-1 text-sm text-slate-500">
                  Submit an appeal or grievance to start tracking it.
                </p>
                <Link
                  href="/cases/new"
                  className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  Submit New Appeal
                </Link>
              </div>
            ) : (
              <div className="grid gap-3">
                {studentCases.slice(0, 5).map((item) => (
                  <Link
                    key={item.id}
                    href={`/cases/${item.id}`}
                    className="group grid gap-3 rounded-xl border border-slate-200 bg-surface p-4 transition-all duration-200 hover:border-brand-500 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-brand-700">
                        {item.caseNumber}
                      </p>
                      <p className="mt-1 truncate font-semibold text-slate-900 group-hover:text-brand-700">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.category.name} · {item.department.name} · Submitted{' '}
                        {formatDate(item.submissionDate)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <div className="sm:text-right">
                        <StatusBadge status={item.currentStatus} />
                        <p className="mt-1.5 text-xs text-slate-500">
                          {item.currentLevel ? `${formatStatus(item.currentLevel)} · ` : ''}
                          Updated {formatDate(item.updatedAt)}
                        </p>
                      </div>
                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600"
                        aria-hidden="true"
                      />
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
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Active Role
                </p>
                <p className="font-display text-base font-semibold text-slate-900">{roleLabel}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Account status:{' '}
              <span className="font-semibold text-emerald-700">{user.accountStatus}</span>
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
                  <p className="text-xs text-slate-500">Create and manage authority accounts</p>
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
                  <p className="font-display text-base font-semibold text-slate-900">Review Queue</p>
                  <p className="text-xs text-slate-500">Cases assigned to {roleLabel}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
