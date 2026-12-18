'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, PageLoadingSkeleton, StudentCaseDetailSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import { getCaseEvidenceDownloadUrl, getStudentCaseDetail } from '@/lib/cases';
import { CourtReferralSummary } from '@/components/court/CourtReferralSummary';
import type { CaseDetail } from '@/types/case';

function formatStatus(status: string) {
  return status.toLowerCase().split('_').map((part) =>
    part.charAt(0).toUpperCase() + part.slice(1),
  ).join(' ');
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function StudentCaseDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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
    setErrorCode(null);

    void getStudentCaseDetail(params.id)
      .then((response) => {
        if (isCurrent) setCaseDetail(response.data);
      })
      .catch((loadError: unknown) => {
        if (!isCurrent) return;
        if (loadError instanceof ApiClientError) {
          setErrorCode(loadError.code);
          setError(
            loadError.status === 403 || loadError.status === 404
              ? 'This case could not be found or you are not authorized to view it.'
              : getUserFacingApiError(loadError, 'The case could not be loaded. Please try again.'),
          );
        } else {
          setError('The case could not be loaded. Please try again.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => { isCurrent = false; };
  }, [loadAttempt, params.id, user]);

  const downloadDocument = async (documentId: string) => {
    setDownloadingId(documentId);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      window.open(response.data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (downloadError) {
      setError(
        getUserFacingApiError(downloadError, 'A secure download could not be started.'),
      );
    } finally {
      setDownloadingId(null);
    }
  };

  if (isAuthLoading || !user) {
    return <PageLoadingSkeleton label="Verifying your session" />;
  }

  return (
    <PageContainer
      title={caseDetail ? caseDetail.caseNumber : 'Case Details'}
      description={caseDetail ? `${caseDetail.category.name} · ${caseDetail.department.name}` : undefined}
      maxWidth="2xl"
    >
      {isLoading ? (
        <StudentCaseDetailSkeleton />
      ) : error ? (
        <Alert variant={errorCode === 'FORBIDDEN' || errorCode === 'CASE_NOT_FOUND' ? 'warning' : 'error'} title="Case unavailable">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="font-semibold underline">
              Retry
            </button>
          </div>
        </Alert>
      ) : caseDetail ? (
        <div className="grid gap-4 sm:gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="grid min-w-0 gap-6">
            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Current status</p>
                  <span className="mt-2 inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
                    {formatStatus(caseDetail.currentStatus)}
                  </span>
                </div>
                <ShieldCheck className="h-6 w-6 text-brand-600" aria-hidden="true" />
              </div>
              <h2 className="mt-5 break-words font-display text-xl font-bold text-slate-900">{caseDetail.title}</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{caseDetail.description}</p>
            </section>

            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">Case Timeline</h2>
              {caseDetail.histories.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No timeline updates are available yet.</p>
              ) : (
                <ol className="mt-5 grid gap-0">
                  {[...caseDetail.histories].sort((a, b) => new Date(a.activityDate).getTime() - new Date(b.activityDate).getTime()).map((history, index) => (
                    <li key={history.id} className="relative grid grid-cols-[20px_1fr] gap-3 pb-5 last:pb-0">
                      {index < caseDetail.histories.length - 1 && (
                        <span className="absolute bottom-0 left-[7px] top-4 w-px bg-slate-200" aria-hidden="true" />
                      )}
                      <span className="relative mt-1 h-4 w-4 rounded-full border-2 border-brand-500 bg-surface" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800">{history.activityDescription}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatStatus(history.newStatus)} · {formatDateTime(history.activityDate)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {caseDetail.decisions.length > 0 && (
              <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
                <h2 className="font-display text-lg font-bold text-slate-900">Visible Decisions</h2>
                <div className="mt-4 grid gap-3">
                  {caseDetail.decisions.map((decision) => (
                    <article key={decision.id} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">{formatStatus(decision.outcome)}</p>
                        <p className="text-xs text-slate-500">{formatDateTime(decision.decisionDate)}</p>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-600">{decision.description}</p>
                      <p className="mt-2 text-xs font-medium text-slate-500">Authority: {formatStatus(decision.authorityLevel)}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {caseDetail.courtReferral && (
              <CourtReferralSummary
                courtReferral={caseDetail.courtReferral}
                courtDocuments={caseDetail.documents.filter(
                  (document) => document.documentType === 'COURT_DOCUMENT',
                )}
              />
            )}
          </div>

          <aside className="grid min-w-0 content-start gap-4 md:sticky md:top-6 md:self-start">
            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">Case Information</h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 text-sm sm:grid-cols-1 md:grid-cols-1">
                <div><dt className="text-xs text-slate-500">Case number</dt><dd className="mt-1 font-semibold text-slate-900">{caseDetail.caseNumber}</dd></div>
                <div><dt className="text-xs text-slate-500">Category</dt><dd className="mt-1 text-slate-800">{caseDetail.category.name}</dd></div>
                <div><dt className="text-xs text-slate-500">Department</dt><dd className="mt-1 text-slate-800">{caseDetail.department.name}</dd></div>
                <div><dt className="text-xs text-slate-500">Submitted</dt><dd className="mt-1 text-slate-800">{formatDateTime(caseDetail.submissionDate)}</dd></div>
                <div className="col-span-2 sm:col-span-1 md:col-span-1"><dt className="text-xs text-slate-500">Latest update</dt><dd className="mt-1 text-slate-800">{formatDateTime(caseDetail.updatedAt)}</dd></div>
              </dl>
            </section>

            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">Evidence Documents</h2>
              {caseDetail.documents.filter((doc) => doc.documentType === 'EVIDENCE').length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No evidence documents are available.</p>
              ) : (
                <div className="mt-3 grid gap-2">
                  {caseDetail.documents
                    .filter((doc) => doc.documentType === 'EVIDENCE')
                    .map((document) => (
                    <button
                      type="button"
                      key={document.id}
                      onClick={() => void downloadDocument(document.id)}
                      disabled={downloadingId === document.id}
                      title={document.fileName}
                      aria-label={`Download evidence ${document.fileName}`}
                      className="flex min-h-11 w-full max-w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{document.fileName}</span>
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      ) : null}
    </PageContainer>
  );
}
