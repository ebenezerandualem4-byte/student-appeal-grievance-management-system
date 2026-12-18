'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Eye, FolderKanban, Inbox, RefreshCw } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { listDepartmentCases } from '@/lib/department';
import type { CaseListItem } from '@/types/case';

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}

function isActiveDepartmentStatus(item: CaseListItem) {
  return (
    item.currentLevel === 'DEPARTMENT' &&
    ['FORWARDED_TO_DEPARTMENT', 'DEPARTMENT_REVIEW'].includes(
      item.currentStatus,
    )
  );
}

export function DepartmentDashboard() {
  const { user } = useAuth();
  const [counts, setCounts] = useState({
    active: 0,
    forwarded: 0,
    review: 0,
    closed: 0,
  });
  const [recentCases, setRecentCases] = useState<CaseListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    void Promise.all([
      listDepartmentCases(1, 1, 'FORWARDED_TO_DEPARTMENT'),
      listDepartmentCases(1, 1, 'DEPARTMENT_REVIEW'),
      listDepartmentCases(1, 1, 'RESOLVED_CLOSED'),
    ])
      .then(([forwardedCases, reviewCases, closedCases]) => {
        if (!active) return;
        const forwardedCount = forwardedCases.meta.totalItems;
        const reviewCount = reviewCases.meta.totalItems;
        setCounts({
          active: forwardedCount + reviewCount,
          forwarded: forwardedCount,
          review: reviewCount,
          closed: closedCases.meta.totalItems,
        });
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Department summary could not be loaded.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    void listDepartmentCases(1, 5)
      .then((recent) => {
        if (active) setRecentCases(recent.items);
      })
      .catch((recentError: unknown) => {
        if (!active) return;
        setRecentCases([]);
        setError((current) =>
          current ??
          (recentError instanceof Error
            ? recentError.message
            : 'Recent cases could not be loaded.'),
        );
      });

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  return (
    <PageContainer
      title={user ? `Welcome, ${user.fullName}` : 'Welcome'}
      description={`Signed in as Department Head (${user?.email ?? ''})`}
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={isLoading}
          aria-label="Refresh department dashboard"
          title="Refresh department dashboard"
          className="h-10 w-10 px-0"
          onClick={() => setLoadAttempt((attempt) => attempt + 1)}
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </Button>
      }
    >
      {error && (
        <Alert variant="error" title="Unable to load summary" className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>

        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Active cases
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900">
                {counts.active}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <FolderKanban className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <Link
            href="/department/cases"
            className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-700"
          >
            Open case queue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Newly forwarded
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900">
                {counts.forwarded}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Inbox className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Under review
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900">
                {counts.review}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Closed
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-slate-900">
                {counts.closed}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>

      <section className="mt-8" aria-labelledby="department-recent-cases-heading">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="department-recent-cases-heading"
            className="font-display text-xl font-bold text-slate-900"
          >
            Recent Cases
          </h2>
          <Link
            href="/department/cases"
            className="text-sm font-semibold text-brand-700 hover:text-brand-800"
          >
            View all cases
          </Link>
        </div>

        {isLoading && recentCases.length === 0 ? (
          <div className="grid gap-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : recentCases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
            <Inbox className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-800">No recent cases</p>
            <p className="mt-1 text-sm text-slate-500">
              Cases forwarded to your department will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {recentCases.map((item) => (
              <article
                key={item.id}
                className="grid gap-3 rounded-xl border border-slate-200 bg-surface p-4 transition-colors hover:border-brand-300 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-brand-700">
                    {item.caseNumber}
                  </p>
                  <p className="mt-1 truncate font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.category.name} · {item.department.name} · Submitted{' '}
                    {formatDate(item.submissionDate)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="sm:text-right">
                    <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                      {formatStatus(item.currentStatus)}
                    </span>
                    <span
                      className={`ml-2 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                        isActiveDepartmentStatus(item)
                          ? 'bg-brand-50 text-brand-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isActiveDepartmentStatus(item) ? 'Active' : 'Read-only'}
                    </span>
                    <p className="mt-1 text-xs text-slate-500">
                      Updated {formatDate(item.updatedAt)}
                    </p>
                  </div>
                  <Link
                    href={`/department/cases/${item.id}`}
                    aria-label={
                      item.currentStatus === 'RESOLVED_CLOSED' ||
                      item.currentLevel !== 'DEPARTMENT'
                        ? `View read-only case ${item.caseNumber}`
                        : `Review case ${item.caseNumber}`
                    }
                    title={
                      item.currentStatus === 'RESOLVED_CLOSED' ||
                      item.currentLevel !== 'DEPARTMENT'
                        ? 'View read-only'
                        : 'Review case'
                    }
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </PageContainer>
  );
}
