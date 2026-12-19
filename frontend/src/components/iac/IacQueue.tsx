'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, RefreshCw, Search } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, PageLoadingSkeleton, Select } from '@/components/ui';
import { listIacCases } from '@/lib/iac';
import type { CaseListItem } from '@/types/case';
import type { IacQueueResult } from '@/types/iac';

const PAGE_LIMIT = 10;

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

function isIacCase(item: CaseListItem) {
  return (
    item.currentLevel === 'INITIAL_APPEAL_COMMITTEE' &&
    ['SUBMITTED', 'UNDER_INVESTIGATION'].includes(item.currentStatus)
  );
}

export function IacQueue() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<IacQueueResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    void listIacCases(page, PAGE_LIMIT, status || undefined)
      .then((response) => {
        if (active) setResult(response);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          getUserFacingApiError(loadError, 'The committee queue could not be loaded.'),
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadAttempt, page, status]);

  const cases = (result?.items ?? [])
    .filter(isIacCase)
    .filter((item) => {
      const needle = search.trim().toLowerCase();
      return (
        !needle ||
        item.caseNumber.toLowerCase().includes(needle) ||
        item.title.toLowerCase().includes(needle) ||
        item.category.name.toLowerCase().includes(needle) ||
        item.department.name.toLowerCase().includes(needle) ||
        item.student.fullName.toLowerCase().includes(needle)
      );
    });

  if (isLoading && !result) {
    return <PageLoadingSkeleton label="Loading the committee queue" />;
  }

  return (
    <PageContainer
      title="Initial Appeal Committee"
      description="Review eligible cases, prepare investigation reports, and forward completed cases to their departments."
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={isLoading}
          aria-label="Refresh committee queue"
          title="Refresh committee queue"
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
        <Alert variant="error" title="Unable to load queue">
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

      <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
          Search this page
          <span className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Case, student, category, department"
              className="h-12 w-full rounded-xl border border-slate-300 bg-surface pl-9 pr-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </span>
        </label>
        <Select
          label="Status"
          value={status}
          onChange={(event) => {
            setPage(1);
            setStatus(event.target.value);
          }}
          options={[
            { value: 'SUBMITTED', label: 'Submitted' },
            { value: 'UNDER_INVESTIGATION', label: 'Under investigation' },
          ]}
          placeholder="All active statuses"
        />
      </div>

      {isLoading && result && (
        <p role="status" className="mb-3 text-sm text-slate-500">
          Updating queue…
        </p>
      )}

      {!error && !isLoading && cases.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
          <p className="font-semibold text-slate-800">
            {result?.items.length ? 'No matching cases' : 'Your queue is clear'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {result?.items.length
              ? 'Try another search or status filter.'
              : 'Eligible cases forwarded to the committee will appear here.'}
          </p>
        </div>
      )}

      {!error && result && cases.length === 0 && result.meta.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((current) => Math.max(current - 1, 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {result.meta.page} of {result.meta.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || page >= result.meta.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {!error && cases.length > 0 && (
        <section aria-label="Assigned committee cases" aria-busy={isLoading}>
          <div className="mb-3 flex items-center justify-between text-sm text-slate-600">
            <p>
              Showing {cases.length} eligible case{cases.length === 1 ? '' : 's'} on this page
            </p>
            {result?.meta && (
              <p>
                Page {result.meta.page} of {Math.max(result.meta.totalPages, 1)}
              </p>
            )}
          </div>
          <div className="grid gap-3">
            {cases.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-surface p-4 shadow-xs transition-colors hover:border-brand-300 sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
                      {item.caseNumber}
                    </p>
                    <h2 className="mt-1 break-words font-display text-lg font-bold text-slate-900">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {item.category.name} · {item.department.name}
                    </p>
                    <p className="mt-2 text-sm text-slate-700">
                      Submitted by {item.student.fullName} on {formatDate(item.submissionDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                      {formatStatus(item.currentStatus)}
                    </span>
                    <Link
                      href={`/iac/cases/${encodeURIComponent(item.id)}`}
                      aria-label={`Review case ${item.caseNumber}`}
                      title={`Review case ${item.caseNumber}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => Math.max(current - 1, 1))}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-600">
              {result?.meta.totalItems ?? 0} cases in your permitted scope
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={
                isLoading ||
                !result ||
                page >= result.meta.totalPages
              }
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </section>
      )}
    </PageContainer>
  );
}
