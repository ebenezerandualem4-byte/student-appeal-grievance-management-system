'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, FileText, Search } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, PageLoadingSkeleton, StudentCasesSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { listStudentCases } from '@/lib/cases';
import type { CaseListItem, CaseListMeta } from '@/types/case';

function formatStatus(status: string) {
  return status.toLowerCase().split('_').map((part) =>
    part.charAt(0).toUpperCase() + part.slice(1),
  ).join(' ');
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}

export default function StudentCasesPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [meta, setMeta] = useState<CaseListMeta | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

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
    void listStudentCases(page, 10, status || undefined)
      .then((result) => {
        if (isCurrent) {
          setCases(result.items);
          setMeta(result.meta);
        }
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(getUserFacingApiError(loadError, 'Cases could not be loaded.'));
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => { isCurrent = false; };
  }, [loadAttempt, page, status, user]);

  const normalizedSearch = search.trim().toLowerCase();
  const visibleCases = normalizedSearch
    ? cases.filter((item) =>
        item.caseNumber.toLowerCase().includes(normalizedSearch) ||
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.name.toLowerCase().includes(normalizedSearch),
      )
    : cases;

  if (isAuthLoading || !user) return <PageLoadingSkeleton label="Verifying your session" />;

  return (
    <PageContainer title="My Cases" description="View the status and latest updates for your submitted cases." maxWidth="2xl">
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]">
        <label className="relative block">
          <span className="sr-only">Search cases</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search case number, title, or category"
            className="h-11 w-full rounded-xl border border-slate-300 bg-surface pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-brand-500"
          />
        </label>
        <label>
          <span className="sr-only">Filter by status</span>
          <select
            value={status}
            onChange={(event) => { setPage(1); setStatus(event.target.value); }}
            className="h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-sm text-slate-900 outline-none focus:border-brand-500"
          >
            <option value="">All statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_INVESTIGATION">Under investigation</option>
            <option value="DEPARTMENT_REVIEW">Department review</option>
            <option value="COLLEGE_REVIEW">College review</option>
            <option value="AVP_REVIEW">AVP review</option>
            <option value="PRESIDENT_REVIEW">President review</option>
            <option value="COURT_OUTCOME_RECORDED">Court outcome recorded</option>
            <option value="RESOLVED_CLOSED">Resolved and closed</option>
          </select>
        </label>
      </div>

      {isLoading ? (
        <StudentCasesSkeleton />
      ) : error ? (
        <Alert variant="error" title="Unable to load cases">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" className="font-semibold underline" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry</button>
          </div>
        </Alert>
      ) : visibleCases.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-slate-800">{normalizedSearch || status ? 'No matching cases' : 'No cases submitted yet'}</p>
          <p className="mt-1 text-sm text-slate-500">
            {normalizedSearch || status ? 'Try a different search or status filter.' : 'Submit an appeal or grievance to get started.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {visibleCases.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 bg-surface p-4 transition-all duration-200 hover:border-brand-500 hover:shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-5"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-700">{item.caseNumber}</p>
                <p className="mt-1 break-words font-semibold text-slate-900">{item.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {item.category.name} · {item.department.name} · Submitted {formatDate(item.submissionDate)}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 sm:mt-0 sm:shrink-0 sm:flex-col sm:items-end">
                <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                  {formatStatus(item.currentStatus)}
                </span>
                <div className="flex items-center gap-2">
                  <p className="hidden text-xs text-slate-500 sm:block">Updated {formatDate(item.updatedAt)}</p>
                  <Link
                    href={`/cases/${item.id}`}
                    aria-label={`View details for ${item.caseNumber}`}
                    title="View case details"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-brand-200 bg-brand-50 text-brand-700 transition-colors duration-200 hover:border-brand-500 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                  >
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Previous</button>
          <span className="text-sm text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Next</button>
        </div>
      )}
    </PageContainer>
  );
}
