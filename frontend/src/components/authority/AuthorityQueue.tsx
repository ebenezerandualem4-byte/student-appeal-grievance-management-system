'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, RefreshCw, Search } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, PageLoadingSkeleton, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { listAuthorityCases } from '@/lib/authority';
import type { CaseListItem } from '@/types/case';
import type { AuthorityQueueResult } from '@/types/authority';

const PAGE_LIMIT = 10;

const STATUS_OPTIONS: Record<string, Array<{ value: string; label: string }>> = {
  COLLEGE: [
    { value: 'ACTIVE', label: 'Active authority cases' },
    { value: '', label: 'All authority statuses' },
    { value: 'ESCALATED_TO_COLLEGE', label: 'Escalated to College' },
    { value: 'COLLEGE_REVIEW', label: 'College review' },
    { value: 'RESOLVED_CLOSED', label: 'Resolved and closed' },
  ],
  ACADEMIC_VICE_PRESIDENT: [
    { value: 'ACTIVE', label: 'Active authority cases' },
    { value: '', label: 'All authority statuses' },
    { value: 'ESCALATED_TO_AVP', label: 'Escalated to AVP' },
    { value: 'AVP_REVIEW', label: 'AVP review' },
    { value: 'RESOLVED_CLOSED', label: 'Resolved and closed' },
  ],
  PRESIDENT: [
    { value: 'ACTIVE', label: 'Active authority cases' },
    { value: '', label: 'All authority statuses' },
    { value: 'ESCALATED_TO_PRESIDENT', label: 'Escalated to President' },
    { value: 'PRESIDENT_REVIEW', label: 'President review' },
    { value: 'REFERRED_TO_COURT', label: 'Referred to Court (pending outcome)' },
    { value: 'COURT_OUTCOME_RECORDED', label: 'Court outcome recorded' },
    { value: 'RESOLVED_CLOSED', label: 'Resolved and closed' },
  ],
};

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

function isActiveAuthorityCase(item: CaseListItem, role: string | undefined) {
  if (role === 'COLLEGE') {
    return (
      item.currentLevel === 'COLLEGE' &&
      ['ESCALATED_TO_COLLEGE', 'COLLEGE_REVIEW'].includes(item.currentStatus)
    );
  }
  if (role === 'ACADEMIC_VICE_PRESIDENT') {
    return (
      item.currentLevel === 'ACADEMIC_VICE_PRESIDENT' &&
      ['ESCALATED_TO_AVP', 'AVP_REVIEW'].includes(item.currentStatus)
    );
  }
  if (role === 'PRESIDENT') {
    return (
      (item.currentLevel === 'PRESIDENT' &&
        ['ESCALATED_TO_PRESIDENT', 'PRESIDENT_REVIEW'].includes(item.currentStatus)) ||
      (item.currentLevel === 'COURT' &&
        ['REFERRED_TO_COURT', 'COURT_OUTCOME_RECORDED'].includes(item.currentStatus))
    );
  }
  return false;
}

export function AuthorityQueue() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('ACTIVE');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<AuthorityQueueResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    const apiStatus =
      status === '' || status === 'ACTIVE' ? undefined : status;
    void listAuthorityCases(page, PAGE_LIMIT, apiStatus)
      .then((response) => {
        if (active) setResult(response);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          getUserFacingApiError(loadError, 'The authority queue could not be loaded.'),
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt, page, status]);

  const cases = (result?.items ?? []).filter((item: CaseListItem) => {
    const needle = search.trim().toLowerCase();
    const matchesSearch =
      !needle ||
      item.caseNumber.toLowerCase().includes(needle) ||
      item.title.toLowerCase().includes(needle) ||
      item.category.name.toLowerCase().includes(needle) ||
      item.department.name.toLowerCase().includes(needle) ||
      item.student.fullName.toLowerCase().includes(needle);
    const matchesView =
      status === ''
        ? true
        : status === 'ACTIVE'
          ? isActiveAuthorityCase(item, user?.role)
          : item.currentStatus === status;
    return matchesView && matchesSearch;
  });

  if (isLoading && !result) {
    return <PageLoadingSkeleton label="Loading authority cases" />;
  }

  const roleLabel =
    user?.role === 'ACADEMIC_VICE_PRESIDENT'
      ? 'Academic Vice President'
      : user?.role === 'PRESIDENT'
        ? 'President'
        : 'College';

  return (
    <PageContainer
      title={`${roleLabel} case queue`}
      description="Review cases assigned to your current authority stage and record a formal decision."
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={isLoading}
          aria-label="Refresh authority queue"
          title="Refresh authority queue"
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
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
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
          options={STATUS_OPTIONS[user?.role ?? 'COLLEGE'] ?? []}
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
            {search || status ? 'No matching cases' : 'Your authority queue is clear'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Cases assigned to this authority stage will appear here.
          </p>
        </div>
      )}

      {!error && cases.length > 0 && (
        <section aria-label="Authority cases" aria-busy={isLoading}>
          <div className="mb-3 flex items-center justify-between text-sm text-slate-600">
            <p>
              Showing {cases.length} case{cases.length === 1 ? '' : 's'} on this page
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
                      Student: {item.student.fullName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Submitted {formatDate(item.submissionDate)} ·{' '}
                      {formatStatus(item.currentStatus)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        isActiveAuthorityCase(item, user?.role)
                          ? 'bg-brand-50 text-brand-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isActiveAuthorityCase(item, user?.role)
                        ? 'Active'
                        : 'Read-only'}
                    </span>
                    <Link
                      href={`/authority/cases/${item.id}`}
                      aria-label={
                        isActiveAuthorityCase(item, user?.role)
                          ? `Review case ${item.caseNumber}`
                          : item.currentStatus === 'RESOLVED_CLOSED'
                            ? `View read-only closed case ${item.caseNumber}`
                            : `View read-only case ${item.caseNumber}`
                      }
                      title={
                        isActiveAuthorityCase(item, user?.role)
                          ? 'Review case'
                          : item.currentStatus === 'RESOLVED_CLOSED'
                            ? 'View read-only closed case'
                            : 'View read-only'
                      }
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {result && result.meta.totalPages > 1 && (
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
    </PageContainer>
  );
}
