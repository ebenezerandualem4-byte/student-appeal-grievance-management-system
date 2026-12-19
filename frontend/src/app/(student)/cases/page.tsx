'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, FilePlus2, FileText, Search, X } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  PageLoadingSkeleton,
  StatusBadge,
  StudentCasesSkeleton,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getUserFacingApiError } from '@/lib/apiClient';
import { getDashboardPathForRole } from '@/lib/auth';
import {
  formatDate,
  formatStatus,
  matchesStatusGroup,
  STATUS_FILTER_OPTIONS,
  type CaseStatusGroup,
} from '@/lib/caseDisplay';
import { listStudentCases } from '@/lib/cases';
import type { CaseListItem, CaseListMeta } from '@/types/case';

const GROUP_CHIPS: { value: CaseStatusGroup; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const VALID_GROUPS = new Set<CaseStatusGroup>(['all', 'active', 'pending', 'resolved', 'closed']);
const PAGE_SIZE = 10;

function StudentCasesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();

  const initialStatus = searchParams.get('status') ?? '';
  const rawGroup = searchParams.get('group') as CaseStatusGroup | null;
  const initialGroup: CaseStatusGroup =
    !initialStatus && rawGroup && VALID_GROUPS.has(rawGroup) ? rawGroup : 'all';
  const initialSearch = searchParams.get('q') ?? '';
  const rawPage = Number(searchParams.get('page') ?? '1');
  const initialPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [meta, setMeta] = useState<CaseListMeta | null>(null);
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState(initialStatus);
  const [group, setGroup] = useState<CaseStatusGroup>(initialGroup);
  const [search, setSearch] = useState(initialSearch);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Sync URL query parameters so back navigation and refreshes preserve filters.
  const syncUrl = useCallback(
    (next: { status: string; group: CaseStatusGroup; q: string; page: number }) => {
      const params = new URLSearchParams();
      if (next.status) params.set('status', next.status);
      else if (next.group !== 'all') params.set('group', next.group);
      if (next.q.trim()) params.set('q', next.q.trim());
      if (next.page > 1) params.set('page', String(next.page));
      const query = params.toString();
      router.replace(query ? `/cases?${query}` : '/cases', { scroll: false });
    },
    [router],
  );

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'STUDENT') router.replace('/dashboard');
  }, [isAuthLoading, router, user]);

  useEffect(() => {
    if (!user || user.role !== 'STUDENT') return;

    let isCurrent = true;
    setIsLoading(true);
    setError(null);

    // Fetch a full batch when filtering by status group so counts stay accurate client-side.
    const usesGroupFilter = !status && group !== 'all';
    const requestPage = usesGroupFilter ? 1 : page;
    const requestLimit = usesGroupFilter ? 100 : PAGE_SIZE;

    void listStudentCases(requestPage, requestLimit, status || undefined)
      .then((result) => {
        if (!isCurrent) return;
        setCases(result.items);
        setMeta(result.meta);
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(getUserFacingApiError(loadError, 'Cases could not be loaded.'));
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [group, loadAttempt, page, status, user]);

  const usesGroupFilter = !status && group !== 'all';
  const normalizedSearch = search.trim().toLowerCase();

  const filteredByGroup = usesGroupFilter
    ? cases.filter((item) => matchesStatusGroup(item.currentStatus, group))
    : cases;

  const visibleCases = normalizedSearch
    ? filteredByGroup.filter(
        (item) =>
          item.caseNumber.toLowerCase().includes(normalizedSearch) ||
          item.title.toLowerCase().includes(normalizedSearch) ||
          item.category.name.toLowerCase().includes(normalizedSearch) ||
          item.department.name.toLowerCase().includes(normalizedSearch),
      )
    : filteredByGroup;

  const totalPages = usesGroupFilter
    ? Math.max(1, Math.ceil(visibleCases.length / PAGE_SIZE))
    : meta?.totalPages ?? 1;
  const safePage = Math.min(page, totalPages);
  const paginatedCases = usesGroupFilter
    ? visibleCases.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : visibleCases;

  const hasActiveFilters = Boolean(normalizedSearch || status || group !== 'all');

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
    syncUrl({ status, group, q: value, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setGroup('all');
    setPage(1);
    syncUrl({ status: value, group: 'all', q: search, page: 1 });
  };

  const handleGroupChange = (nextGroup: CaseStatusGroup) => {
    setGroup(nextGroup);
    setStatus('');
    setPage(1);
    syncUrl({ status: '', group: nextGroup, q: search, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    syncUrl({ status, group, q: search, page: nextPage });
  };

  const handleClearFilters = () => {
    setSearch('');
    setStatus('');
    setGroup('all');
    setPage(1);
    syncUrl({ status: '', group: 'all', q: '', page: 1 });
  };

  if (isAuthLoading || !user) return <PageLoadingSkeleton label="Verifying your session" />;

  const showSearchScopeHint = !isLoading && !error && !usesGroupFilter && (meta?.totalPages ?? 1) > 1 && normalizedSearch;

  return (
    <PageContainer
      title="My Cases"
      description="View the status and latest updates for your submitted cases."
      maxWidth="2xl"
      breadcrumbs={[
        { label: 'Dashboard', href: getDashboardPathForRole(user.role) },
        { label: 'My Cases' },
      ]}
      actions={
        <Link
          href="/cases/new"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          Submit New Appeal
        </Link>
      }
    >
      {/* Quick status filter chips */}
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Quick status filters">
        {GROUP_CHIPS.map((chip) => {
          const isSelected = !status && group === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => handleGroupChange(chip.value)}
              aria-pressed={isSelected}
              className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                isSelected
                  ? 'bg-brand-action text-on-brand shadow-xs'
                  : 'border border-slate-300 bg-surface text-slate-700 hover:border-brand-400 hover:bg-brand-50'
              }`}
            >
              {chip.label}
            </button>
          );
        })}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {/* Search + exact status dropdown */}
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_240px]">
        <label className="relative block">
          <span className="sr-only">Search cases</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder="Search case number, title, category, or department"
            className="h-11 w-full rounded-xl border border-slate-300 bg-surface pl-10 pr-9 text-sm text-slate-900 outline-none transition-colors focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>
        <label>
          <span className="sr-only">Filter by exact status</span>
          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            className="h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-sm text-slate-900 outline-none transition-colors focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          >
            <option value="">All exact statuses</option>
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!isLoading && !error && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p className="tabular-nums">
            Showing {paginatedCases.length} of{' '}
            {usesGroupFilter || normalizedSearch ? visibleCases.length : meta?.totalItems ?? cases.length}{' '}
            case{(usesGroupFilter || normalizedSearch ? visibleCases.length : meta?.totalItems ?? cases.length) === 1 ? '' : 's'}
            {status ? ` · Status: ${formatStatus(status)}` : group !== 'all' ? ` · Group: ${formatStatus(group)}` : ''}
          </p>
          {showSearchScopeHint && (
            <p>Search filters the currently loaded page only.</p>
          )}
        </div>
      )}

      {isLoading ? (
        <StudentCasesSkeleton />
      ) : error ? (
        <Alert variant="error" title="Unable to load cases">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry
            </button>
          </div>
        </Alert>
      ) : paginatedCases.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-slate-800">
            {hasActiveFilters ? 'No matching cases' : 'No cases submitted yet'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters
              ? 'Try clearing your search or choosing a different status filter.'
              : 'Submit an appeal or grievance to get started.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-surface px-4 text-sm font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50"
              >
                Clear filters
              </button>
            ) : (
              <Link
                href="/cases/new"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Submit New Appeal
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {paginatedCases.map((item) => (
            <Link
              key={item.id}
              href={`/cases/${item.id}`}
              className="group block rounded-xl border border-slate-200 bg-surface p-4 transition-all duration-200 hover:border-brand-500 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:flex sm:items-center sm:justify-between sm:gap-5"
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold text-brand-700">{item.caseNumber}</p>
                <p className="mt-1 break-words font-semibold text-slate-900 group-hover:text-brand-700">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {item.category.name} · {item.department.name} · Submitted{' '}
                  {formatDate(item.submissionDate)}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 sm:mt-0 sm:shrink-0 sm:justify-end">
                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  <StatusBadge status={item.currentStatus} />
                  <p className="text-xs text-slate-500">
                    Updated {formatDate(item.updatedAt)}
                  </p>
                </div>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors group-hover:border-brand-200 group-hover:bg-brand-50 group-hover:text-brand-700">
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {!isLoading && !error && totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => handlePageChange(safePage - 1)}
            className="min-h-10 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-sm tabular-nums text-slate-500">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => handlePageChange(safePage + 1)}
            className="min-h-10 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </PageContainer>
  );
}

export default function StudentCasesPage() {
  return (
    <Suspense fallback={<PageLoadingSkeleton label="Loading your cases" />}>
      <StudentCasesContent />
    </Suspense>
  );
}
