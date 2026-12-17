'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, FolderKanban, Inbox, RefreshCw } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { listDepartmentCases } from '@/lib/department';

export function DepartmentDashboard() {
  const { user } = useAuth();
  const [counts, setCounts] = useState({
    active: 0,
    forwarded: 0,
    review: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    void Promise.all([
      listDepartmentCases(1, 1),
      listDepartmentCases(1, 1, 'FORWARDED_TO_DEPARTMENT'),
      listDepartmentCases(1, 1, 'DEPARTMENT_REVIEW'),
    ])
      .then(([allCases, forwardedCases, reviewCases]) => {
        if (!active) return;
        setCounts({
          active: allCases.meta.totalItems,
          forwarded: forwardedCases.meta.totalItems,
          review: reviewCases.meta.totalItems,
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

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  return (
    <PageContainer
      title="Department Dashboard"
      description={
        user?.departmentId
          ? 'Review your department’s assigned appeals and formal decisions.'
          : 'Review your department’s assigned appeals and formal decisions.'
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          isLoading={isLoading}
          loadingText="Refreshing"
          onClick={() => setLoadAttempt((attempt) => attempt + 1)}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
      </div>
    </PageContainer>
  );
}
