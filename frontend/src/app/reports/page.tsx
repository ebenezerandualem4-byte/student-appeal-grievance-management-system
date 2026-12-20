
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  CheckCircle2,
  Clock3,
  FileText,
  Inbox,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';

import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  Button,
  LoadingScreen,
  Select,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getUserFacingApiError } from '@/lib/apiClient';
import { getReportSummary, listReportCases } from '@/lib/reports';
import { listCategories, listDepartments } from '@/lib/reference';

import type {
  CaseStatus,
  ReportCase,
  ReportFilters,
  ReportSummary,
} from '@/types/report';
import type { ReferenceItem } from '@/lib/reference';

const REPORT_ROLES = [
  'DEPARTMENT',
  'COLLEGE',
  'ACADEMIC_VICE_PRESIDENT',
  'PRESIDENT',
  'SYSTEM_ADMIN',
] as const;

const STATUS_OPTIONS: { value: CaseStatus; label: string }[] = [
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_INVESTIGATION', label: 'Under Investigation' },
  { value: 'FORWARDED_TO_DEPARTMENT', label: 'Forwarded to Department' },
  { value: 'DEPARTMENT_REVIEW', label: 'Department Review' },
  { value: 'ESCALATED_TO_COLLEGE', label: 'Escalated to College' },
  { value: 'COLLEGE_REVIEW', label: 'College Review' },
  { value: 'ESCALATED_TO_AVP', label: 'Escalated to AVP' },
  { value: 'AVP_REVIEW', label: 'AVP Review' },
  { value: 'ESCALATED_TO_PRESIDENT', label: 'Escalated to President' },
  { value: 'PRESIDENT_REVIEW', label: 'President Review' },
  { value: 'REFERRED_TO_COURT', label: 'Referred to Court' },
  { value: 'COURT_OUTCOME_RECORDED', label: 'Court Outcome Recorded' },
  { value: 'RESOLVED_CLOSED', label: 'Resolved / Closed' },
];

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(value: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  description,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900">
            {value.toLocaleString()}
          </p>
          <p className="mt-2 text-xs text-slate-500">{description}</p>
        </div>

        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [cases, setCases] = useState<ReportCase[]>([]);
  const [departments, setDepartments] = useState<ReferenceItem[]>([]);
  const [categories, setCategories] = useState<ReferenceItem[]>([]);

  const [filters, setFilters] = useState<ReportFilters>({});
  const [draftFilters, setDraftFilters] = useState<ReportFilters>({});

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const isAuthorized = Boolean(
    user && REPORT_ROLES.includes(user.role as (typeof REPORT_ROLES)[number]),
  );

  const isSystemAdmin = user?.role === 'SYSTEM_ADMIN';
  const isDepartmentUser = user?.role === 'DEPARTMENT';

  useEffect(() => {
    if (isAuthLoading) return;

    if (!user) {
      router.replace('/login');
      return;
    }

    if (!REPORT_ROLES.includes(user.role as (typeof REPORT_ROLES)[number])) {
      if (user.role === 'INITIAL_APPEAL_COMMITTEE') {
        router.replace('/iac');
      } else {
        router.replace('/dashboard');
      }
    }
  }, [isAuthLoading, user, router]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);

    try {
      const result = await getReportSummary();
      setSummary(result);
    } catch (error) {
      setSummaryError(
        getUserFacingApiError(
          error,
          'Report summary could not be loaded. Please try again.',
        ),
      );
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthorized) return;

    let active = true;

    void loadSummary();

    async function loadReferenceData() {
      try {
        const categoryItems = await listCategories();
        if (active) setCategories(categoryItems);
      } catch {
        if (active) setCategories([]);
      }

      if (!isDepartmentUser) {
        try {
          const departmentItems = await listDepartments();
          if (active) setDepartments(departmentItems);
        } catch {
          if (active) setDepartments([]);
        }
      }
    }

    void loadReferenceData();

    return () => {
      active = false;
    };
  }, [isAuthorized, isDepartmentUser, loadSummary]);

  useEffect(() => {
    if (!isAuthorized || isSystemAdmin) return;

    let active = true;

    async function loadCases() {
      setCasesLoading(true);
      setCasesError(null);

      try {
        const result = await listReportCases(filters, page, 10);

        if (!active) return;

        setCases(result.items);
        setTotalPages(result.meta.totalPages);
        setTotalItems(result.meta.totalItems);
      } catch (error) {
        if (!active) return;

        setCasesError(
          getUserFacingApiError(
            error,
            'The report case list could not be loaded. Please try again.',
          ),
        );
      } finally {
        if (active) setCasesLoading(false);
      }
    }

    void loadCases();

    return () => {
      active = false;
    };
  }, [isAuthorized, isSystemAdmin, filters, page, retryCount]);

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setFilters(draftFilters);
  }

  function clearFilters() {
    setDraftFilters({});
    setFilters({});
    setPage(1);
  }

  function getCaseHref(caseId: string) {
    if (user?.role === 'DEPARTMENT') {
      return `/department/cases/${caseId}`;
    }

    return `/authority/cases/${caseId}`;
  }

  if (isAuthLoading || !user || !isAuthorized) {
    return <LoadingScreen message="Verifying report access..." fullPage />;
  }

  return (
    <PageContainer
      title="Case Reports"
      description="View case statistics and authorized case records."
      maxWidth="2xl"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void loadSummary();
            if (!isSystemAdmin) setRetryCount((count) => count + 1);
          }}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      }
    >
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-surface p-4">
        <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
        <p className="text-sm leading-6 text-slate-600">
          Summary totals reflect your authorized reporting scope. Date, status,
          department, and category filters apply to the case list only.
        </p>
      </div>

      {summaryError && (
        <div className="mb-5">
          <Alert variant="error" title="Unable to load report summary">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{summaryError}</span>
              <button
                type="button"
                onClick={() => void loadSummary()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          </Alert>
        </div>
      )}

      {summaryLoading ? (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          aria-label="Loading report summary"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
            />
          ))}
        </div>
      ) : summary ? (
        <section
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          aria-label="Case summary statistics"
        >
          <SummaryCard
            label="Submitted"
            value={summary.submittedCases}
            icon={Inbox}
            description="Newly submitted cases"
          />
          <SummaryCard
            label="Pending"
            value={summary.pendingCases}
            icon={Clock3}
            description="Cases awaiting completion"
          />
          <SummaryCard
            label="Resolved"
            value={summary.resolvedCases}
            icon={CheckCircle2}
            description="Resolved and closed cases"
          />
          <SummaryCard
            label="Escalated"
            value={summary.escalatedCases}
            icon={TrendingUp}
            description="Cases escalated to higher levels"
          />
          <SummaryCard
            label="Total cases"
            value={summary.totalCases}
            icon={FileText}
            description="All cases in reporting scope"
          />
        </section>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-surface p-5 text-sm text-slate-600">
          No summary information is currently available.
        </div>
      )}

      {isSystemAdmin ? (
        <div className="mt-6">
          <Alert variant="info" title="Aggregate reporting">
            Detailed case records are not displayed in this view. Your report
            access is limited to aggregate statistics.
          </Alert>
        </div>
      ) : (
        <>
          <section className="mt-8 rounded-xl border border-slate-200 bg-surface p-4 shadow-xs sm:p-5">
            <div className="mb-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Filter case records
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Narrow the case list using the available filters.
              </p>
            </div>

            <form onSubmit={applyFilters}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="report-start-date"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Start date
                  </label>
                  <input
                    id="report-start-date"
                    type="date"
                    value={draftFilters.startDate ?? ''}
                    onChange={(event) => {
                      const startDate = event.target.value;

                      setDraftFilters((current) => ({
                        ...current,
                        startDate: startDate || undefined,
                        endDate:
                          current.endDate &&
                          startDate &&
                          current.endDate < startDate
                            ? undefined
                            : current.endDate,
                      }));
                    }}
                    className="h-12 rounded-xl border border-slate-300 bg-surface px-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="report-end-date"
                    className="text-sm font-semibold text-slate-700"
                  >
                    End date
                  </label>
                  <input
                    id="report-end-date"
                    type="date"
                    min={draftFilters.startDate || undefined}
                    value={draftFilters.endDate ?? ''}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        endDate: event.target.value || undefined,
                      }))
                    }
                    className="h-12 rounded-xl border border-slate-300 bg-surface px-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
                  />
                </div>

                <Select
                  label="Case status"
                  value={draftFilters.status ?? ''}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      status: event.target.value as CaseStatus | '',
                    }))
                  }
                  placeholder="All statuses"
                  options={STATUS_OPTIONS}
                />

                <Select
                  label="Category"
                  value={draftFilters.categoryId ?? ''}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      categoryId: event.target.value || undefined,
                    }))
                  }
                  placeholder="All categories"
                  options={categories.map((item) => ({
                    value: item.id,
                    label: item.name,
                  }))}
                />

                {!isDepartmentUser && (
                  <Select
                    label="Department"
                    value={draftFilters.departmentId ?? ''}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        departmentId: event.target.value || undefined,
                      }))
                    }
                    placeholder="All departments"
                    options={departments.map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                  />
                )}
              </div>

              {isDepartmentUser && (
                <p className="mt-3 text-xs text-slate-500">
                  Your case list is automatically restricted to your authorized
                  department.
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                <Button type="submit" size="md">
                  Apply filters
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              </div>
            </form>
          </section>

          <section className="mt-8" aria-labelledby="report-cases-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2
                  id="report-cases-heading"
                  className="font-display text-xl font-bold text-slate-900"
                >
                  Case records
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {totalItems.toLocaleString()} matching records
                </p>
              </div>
            </div>

            {casesError && (
              <div className="mb-4">
                <Alert variant="error" title="Unable to load case records">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{casesError}</span>
                    <button
                      type="button"
                      onClick={() => setRetryCount((count) => count + 1)}
                      className="font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                </Alert>
              </div>
            )}

            {casesLoading ? (
              <div
                role="status"
                aria-label="Loading case records"
                className="rounded-xl border border-slate-200 bg-surface p-8 text-center text-sm text-slate-500"
              >
                Loading case records...
              </div>
            ) : cases.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
                <Inbox
                  className="mx-auto h-9 w-9 text-slate-400"
                  aria-hidden="true"
                />
                <p className="mt-3 font-semibold text-slate-800">
                  No case records found
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Try changing or clearing your filters.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Case number
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Department
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Category
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Status
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Submitted
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Closed
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Action
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {cases.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-4 py-4 font-semibold text-brand-700">
                            {item.caseNumber}
                          </td>
                          <td className="px-4 py-4 text-slate-700">
                            {item.department.name}
                          </td>
                          <td className="px-4 py-4 text-slate-700">
                            {item.category.name}
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                              {formatStatus(item.currentStatus)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                            {formatDate(item.submissionDate)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                            {formatDate(item.closedAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4">
                            <Link
                              href={getCaseHref(item.id)}
                              className="font-semibold text-brand-700 hover:text-brand-900 hover:underline"
                            >
                              View case
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-500">
                Page {page} of {totalPages}
              </p>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || casesLoading}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || casesLoading}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </section>
        </>
      )}
    </PageContainer>
  );
}
