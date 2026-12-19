'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowDownUp,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  Button,
  PageLoadingSkeleton,
  StatusBadge,
  StudentCaseDetailSkeleton,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getDashboardPathForRole } from '@/lib/auth';
import { ApiClientError } from '@/lib/apiClient';
import {
  CASE_LIFECYCLE_STAGES,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatStatus,
  getCaseStageIndex,
  getOutcomeTone,
  getStatusNextStep,
} from '@/lib/caseDisplay';
import { getCaseEvidenceDownloadUrl, getStudentCaseDetail } from '@/lib/cases';
import { CourtReferralSummary } from '@/components/court/CourtReferralSummary';
import type { CaseDetail } from '@/types/case';

interface PreparedDownload {
  documentId: string;
  signedUrl: string;
  expiresInSeconds: number;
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
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [preparedDownload, setPreparedDownload] = useState<PreparedDownload | null>(null);
  const [timelineOrder, setTimelineOrder] = useState<'newest' | 'oldest'>('newest');
  const [copiedCaseNumber, setCopiedCaseNumber] = useState(false);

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

    return () => {
      isCurrent = false;
    };
  }, [loadAttempt, params.id, user]);

  const prepareDocumentDownload = async (documentId: string) => {
    setDownloadError(null);
    setPreparedDownload(null);
    setDownloadingId(documentId);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      const prepared: PreparedDownload = {
        documentId,
        signedUrl: response.data.signedUrl,
        expiresInSeconds: response.data.expiresInSeconds,
      };
      setPreparedDownload(prepared);
      window.setTimeout(() => {
        setPreparedDownload((current) =>
          current?.signedUrl === prepared.signedUrl ? null : current,
        );
      }, response.data.expiresInSeconds * 1000);
    } catch (downloadErr) {
      setDownloadError(
        downloadErr instanceof ApiClientError
          ? downloadErr.message
          : 'A secure download link could not be created. Please try again.',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyCaseNumber = async (caseNumber: string) => {
    try {
      await navigator.clipboard.writeText(caseNumber);
      setCopiedCaseNumber(true);
      window.setTimeout(() => setCopiedCaseNumber(false), 2000);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  };

  if (isAuthLoading || !user) {
    return (
      <PageContainer title="Case" maxWidth="2xl">
        <PageLoadingSkeleton label="Verifying your session" />
      </PageContainer>
    );
  }

  const activeStageIndex = caseDetail ? getCaseStageIndex(caseDetail.currentStatus) : 0;
  const sortedHistories = caseDetail
    ? [...caseDetail.histories].sort((a, b) => {
        const diff = new Date(a.activityDate).getTime() - new Date(b.activityDate).getTime();
        return timelineOrder === 'newest' ? -diff : diff;
      })
    : [];

  return (
    <PageContainer
      title={caseDetail ? caseDetail.caseNumber : 'Case Details'}
      description={
        caseDetail ? `${caseDetail.category.name} · ${caseDetail.department.name}` : undefined
      }
      maxWidth="2xl"
      breadcrumbs={[
        { label: 'Dashboard', href: getDashboardPathForRole(user.role) },
        { label: 'My Cases', href: '/cases' },
        { label: caseDetail?.caseNumber ?? 'Case' },
      ]}
      actions={
        caseDetail ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="print:hidden"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print summary
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <StudentCaseDetailSkeleton />
      ) : error ? (
        <Alert
          variant={errorCode === 'FORBIDDEN' || errorCode === 'CASE_NOT_FOUND' ? 'warning' : 'error'}
          title="Case unavailable"
        >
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
      ) : caseDetail ? (
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
          <div className="grid min-w-0 gap-6">
            {/* Status overview + Lifecycle stepper */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Current status
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={caseDetail.currentStatus} size="md" />
                  </div>
                  <p className="mt-2.5 max-w-2xl text-sm text-slate-600">
                    {getStatusNextStep(caseDetail.currentStatus)}
                  </p>
                </div>
                <ShieldCheck className="h-6 w-6 shrink-0 text-brand-600" aria-hidden="true" />
              </div>

              {/* Stage Progress Stepper */}
              <div className="mt-6 border-t border-slate-200 pt-5" aria-label="Case progress">
                <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-2">
                  {CASE_LIFECYCLE_STAGES.map((stage, index) => {
                    const isCompleted = index < activeStageIndex;
                    const isCurrent = index === activeStageIndex;
                    return (
                      <li key={stage.key} className="relative flex items-start gap-2.5 sm:flex-col sm:items-center sm:text-center">
                        {index < CASE_LIFECYCLE_STAGES.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={`hidden sm:block sm:absolute sm:left-1/2 sm:right-[-50%] sm:top-3.5 sm:h-0.5 ${
                              index < activeStageIndex ? 'bg-brand-600' : 'bg-slate-200'
                            }`}
                          />
                        )}
                        <span
                          className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                            isCompleted
                              ? 'border-brand-600 bg-brand-600 text-on-brand'
                              : isCurrent
                                ? 'border-brand-600 bg-brand-50 text-brand-700'
                                : 'border-slate-300 bg-surface text-slate-400'
                          }`}
                          aria-current={isCurrent ? 'step' : undefined}
                        >
                          {isCompleted ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-semibold ${
                              isCurrent || isCompleted ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {stage.label}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">{stage.description}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <h2 className="break-words font-display text-xl font-bold text-slate-900">
                  {caseDetail.title}
                </h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                  {caseDetail.description}
                </p>
              </div>
            </section>

            {/* Case Timeline */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-slate-900">Case Timeline</h2>
                {caseDetail.histories.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTimelineOrder((current) => (current === 'newest' ? 'oldest' : 'newest'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 print:hidden"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {timelineOrder === 'newest' ? 'Newest first' : 'Oldest first'}
                  </button>
                )}
              </div>

              {sortedHistories.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No timeline updates are available yet.</p>
              ) : (
                <ol className="mt-5 grid gap-0">
                  {sortedHistories.map((history, index) => {
                    const isLatest =
                      timelineOrder === 'newest'
                        ? index === 0
                        : index === sortedHistories.length - 1;
                    return (
                      <li
                        key={history.id}
                        className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-3 pb-5 last:pb-0"
                      >
                        {index < sortedHistories.length - 1 && (
                          <span
                            className="absolute bottom-0 left-[7px] top-4 w-px bg-slate-200"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`relative mt-1 h-4 w-4 rounded-full border-2 ${
                            isLatest
                              ? 'border-brand-600 bg-brand-600 ring-4 ring-brand-100'
                              : 'border-brand-500 bg-surface'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-800">
                              {history.activityDescription}
                            </p>
                            {isLatest && (
                              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                                Latest
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatStatus(history.newStatus)} · {formatDateTime(history.activityDate)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Visible Decisions */}
            {caseDetail.decisions.length > 0 && (
              <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
                <h2 className="font-display text-lg font-bold text-slate-900">Visible Decisions</h2>
                <div className="mt-4 grid gap-3">
                  {caseDetail.decisions.map((decision) => (
                    <article key={decision.id} className="rounded-xl border border-slate-200 bg-page/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge
                          status={decision.outcome}
                          tone={getOutcomeTone(decision.outcome)}
                        />
                        <p className="text-xs text-slate-500">
                          {formatDateTime(decision.decisionDate)}
                        </p>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {decision.description}
                      </p>
                      {decision.recommendation && (
                        <div className="mt-3 rounded-lg border border-slate-200 bg-surface p-3">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Recommendation
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                            {decision.recommendation}
                          </p>
                        </div>
                      )}
                      <p className="mt-3 text-xs font-medium text-slate-500">
                        Authority: {formatStatus(decision.authorityLevel)}
                      </p>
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

          <aside className="grid min-w-0 grid-cols-1 content-start gap-4 md:sticky md:top-20 md:self-start">
            <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">Case Information</h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 text-sm sm:grid-cols-1">
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-xs text-slate-500">Case number</dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <span className="break-all font-mono font-semibold text-slate-900">
                      {caseDetail.caseNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCaseNumber(caseDetail.caseNumber)}
                      aria-label="Copy case number"
                      title={copiedCaseNumber ? 'Copied!' : 'Copy case number'}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 print:hidden"
                    >
                      {copiedCaseNumber ? (
                        <Check className="h-3.5 w-3.5 text-[var(--status-success-fg)]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Category</dt>
                  <dd className="mt-1 text-slate-800">{caseDetail.category.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Department</dt>
                  <dd className="mt-1 text-slate-800">{caseDetail.department.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Current level</dt>
                  <dd className="mt-1 text-slate-800">{formatStatus(caseDetail.currentLevel)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Submitted</dt>
                  <dd className="mt-1 text-slate-800">{formatDateTime(caseDetail.submissionDate)}</dd>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-xs text-slate-500">Latest update</dt>
                  <dd className="mt-1 text-slate-800">{formatDateTime(caseDetail.updatedAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                Evidence Documents ({caseDetail.documents.length})
              </h2>

              {downloadError && (
                <Alert
                  variant="error"
                  title="Download unavailable"
                  className="mt-3"
                  onDismiss={() => setDownloadError(null)}
                >
                  {downloadError}
                </Alert>
              )}

              {caseDetail.documents.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No evidence documents are available.
                </p>
              ) : (
                <div className="mt-3 grid min-w-0 grid-cols-1 gap-2.5">
                  {caseDetail.documents.map((document) => {
                    const isImage = document.mimeType.startsWith('image/');
                    const isReady = preparedDownload?.documentId === document.id;
                    return (
                      <div
                        key={document.id}
                        className="min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-page/50 p-3"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                            {isImage ? (
                              <ImageIcon className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 overflow-hidden">
                            <p
                              className="break-all text-sm font-semibold leading-5 text-slate-800 sm:truncate"
                              title={document.fileName}
                            >
                              {document.fileName}
                            </p>
                            <p className="mt-0.5 break-words text-xs text-slate-500">
                              {formatFileSize(document.fileSizeBytes)} · Uploaded{' '}
                              {formatDate(document.uploadDate)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-col gap-2 print:hidden">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="w-full"
                            isLoading={downloadingId === document.id}
                            loadingText="Preparing..."
                            disabled={Boolean(downloadingId)}
                            onClick={() => void prepareDocumentDownload(document.id)}
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Get secure link
                          </Button>
                          {isReady && (
                            <a
                              href={preparedDownload.signedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-action px-3 text-xs font-semibold text-on-brand transition-colors hover:bg-brand-action-hover"
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Open file
                              <span className="sr-only">
                                (link expires in {preparedDownload.expiresInSeconds} seconds)
                              </span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        </div>
      ) : null}
    </PageContainer>
  );
}
