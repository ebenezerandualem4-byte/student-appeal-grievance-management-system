'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  FileText,
  History,
  ShieldCheck,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, Modal, PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getDashboardPathForRole } from '@/lib/auth';
import { ApiClientError } from '@/lib/apiClient';
import {
  createIacInvestigationReport,
  forwardIacCaseToDepartment,
  getCaseEvidenceDownloadUrl,
  getIacCaseReview,
} from '@/lib/iac';
import type { CaseDetail } from '@/types/case';
import type {
  CreateInvestigationReportPayload,
  ForwardToDepartmentResult,
  IacCaseReviewData,
} from '@/types/iac';

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isEditable(caseDetail: CaseDetail) {
  return (
    caseDetail.currentLevel === 'INITIAL_APPEAL_COMMITTEE' &&
    ['SUBMITTED', 'UNDER_INVESTIGATION'].includes(caseDetail.currentStatus)
  );
}

function ReportForm({
  caseId,
  onSaved,
  onError,
}: {
  caseId: string;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [summary, setSummary] = useState('');
  const [findings, setFindings] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!summary.trim()) errors.summary = 'Enter a brief investigation summary.';
    if (!findings.trim()) errors.findings = 'Enter the investigation findings.';
    if (summary.trim().length > 5000) {
      errors.summary = 'Summary must be 5,000 characters or fewer.';
    }
    if (findings.trim().length > 20000) {
      errors.findings = 'Findings must be 20,000 characters or fewer.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const payload: CreateInvestigationReportPayload = {
        summary: summary.trim(),
        findings: findings.trim(),
      };
      await createIacInvestigationReport(caseId, payload);
      setSummary('');
      setFindings('');
      setFieldErrors({});
      onSaved();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendErrors = error.getFieldErrors();
        if (Object.keys(backendErrors).length > 0) {
          setFieldErrors(backendErrors);
          return;
        }
        onError(getUserFacingApiError(error, 'The report could not be saved. Please try again.'));
      } else {
        onError('The report could not be saved. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-4">
      <div>
        <label htmlFor="report-summary" className="text-sm font-semibold text-slate-700">
          Investigation summary <span className="text-red-600">*</span>
        </label>
        <textarea
          id="report-summary"
          required
          maxLength={5000}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          aria-invalid={Boolean(fieldErrors.summary)}
          aria-describedby={fieldErrors.summary ? 'report-summary-error' : undefined}
          className={`mt-1.5 min-h-24 w-full rounded-xl border bg-surface px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
            fieldErrors.summary
              ? 'border-red-500 focus:border-red-500 focus:ring-red-100'
              : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
          }`}
        />
        <div className="mt-1 flex justify-between gap-3 text-xs text-slate-500">
          {fieldErrors.summary ? (
            <span id="report-summary-error" role="alert" className="text-red-600">
              {fieldErrors.summary}
            </span>
          ) : (
            <span>Briefly summarize the investigation.</span>
          )}
          <span>{summary.length}/5000</span>
        </div>
      </div>

      <div>
        <label htmlFor="report-findings" className="text-sm font-semibold text-slate-700">
          Detailed findings <span className="text-red-600">*</span>
        </label>
        <textarea
          id="report-findings"
          required
          maxLength={20000}
          value={findings}
          onChange={(event) => setFindings(event.target.value)}
          aria-invalid={Boolean(fieldErrors.findings)}
          aria-describedby={fieldErrors.findings ? 'report-findings-error' : undefined}
          className={`mt-1.5 min-h-36 w-full rounded-xl border bg-surface px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
            fieldErrors.findings
              ? 'border-red-500 focus:border-red-500 focus:ring-red-100'
              : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
          }`}
        />
        <div className="mt-1 flex justify-between gap-3 text-xs text-slate-500">
          {fieldErrors.findings ? (
            <span id="report-findings-error" role="alert" className="text-red-600">
              {fieldErrors.findings}
            </span>
          ) : (
            <span>Document evidence reviewed and the committee&apos;s findings.</span>
          )}
          <span>{findings.length}/20000</span>
        </div>
      </div>

      <div>
        <Button type="submit" isLoading={isSaving} loadingText="Saving report">
          Save investigation report
        </Button>
      </div>
    </form>
  );
}

export function IacCaseReview({ caseId }: { caseId: string }) {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [review, setReview] = useState<IacCaseReviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [isForwarding, setIsForwarding] = useState(false);

  const breadcrumbs = [
    { label: 'Dashboard', href: user ? getDashboardPathForRole(user.role) : '/iac' },
    { label: 'Case Queue', href: '/iac/cases' },
    { label: review?.caseDetail.caseNumber ?? 'Case' },
  ];

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    void getIacCaseReview(caseId)
      .then((result) => {
        if (active) setReview(result);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        const message =
          loadError instanceof ApiClientError &&
          (loadError.status === 403 || loadError.status === 404)
            ? 'This case is unavailable or is no longer assigned to the committee.'
            : getUserFacingApiError(loadError, 'The case could not be loaded.');
        setError(message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseId, loadAttempt]);

  async function downloadEvidence(documentId: string) {
    const downloadWindow = window.open('about:blank', '_blank');
    if (!downloadWindow) {
      setFeedback({
        variant: 'warning',
        title: 'Allow pop-ups to download evidence',
        message: 'Your browser blocked the secure download tab. Allow pop-ups and try again.',
      });
      return;
    }
    downloadWindow.opener = null;
    setDownloadingId(documentId);
    setFeedback(null);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      downloadWindow.location.href = response.data.signedUrl;
    } catch (downloadError) {
      downloadWindow.close();
      setFeedback({
        variant: 'error',
        title: 'Evidence unavailable',
        message:
          getUserFacingApiError(downloadError, 'A secure evidence download could not be started.'),
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function forwardCase() {
    if (!review) return;
    setIsForwarding(true);
    setFeedback(null);
    try {
      const response = await forwardIacCaseToDepartment(review.caseDetail.id);
      const result: ForwardToDepartmentResult = response.data;
      setReview((current) =>
        current
          ? {
              ...current,
              caseDetail: {
                ...current.caseDetail,
                currentStatus: result.case.currentStatus,
                currentLevel: result.case.currentLevel,
              },
            }
          : current,
      );
      setForwardOpen(false);
      setFeedback({
        variant: 'success',
        title: 'Case forwarded',
        message: `${result.case.caseNumber} was forwarded to ${result.departmentName}.`,
      });
    } catch (forwardError) {
      setFeedback({
        variant: 'error',
        title: 'Could not forward case',
        message:
          getUserFacingApiError(forwardError, 'The case could not be forwarded. Please try again.'),
      });
    } finally {
      setIsForwarding(false);
    }
  }

  if (isAuthLoading || !user || user.role !== 'INITIAL_APPEAL_COMMITTEE') {
    return <PageContainer title="Case" breadcrumbs={breadcrumbs} maxWidth="2xl"><PageLoadingSkeleton label="Verifying committee access" /></PageContainer>;
  }

  if (isLoading && !review) {
    return <PageContainer title="Case" breadcrumbs={breadcrumbs} maxWidth="2xl"><PageLoadingSkeleton label="Loading case details" /></PageContainer>;
  }

  if (error || !review) {
    return (
      <PageContainer title="Case review" breadcrumbs={breadcrumbs} maxWidth="2xl">
        <Alert variant="error" title="Case unavailable">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error ?? 'The case could not be loaded.'}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry
            </Button>
          </div>
        </Alert>
        <Link href="/iac" className="mt-4 inline-flex text-sm font-semibold text-brand-700 underline">
          Back to IAC queue
        </Link>
      </PageContainer>
    );
  }

  const { caseDetail, reports } = review;
  const editable = isEditable(caseDetail);
  const canForward =
    caseDetail.currentLevel === 'INITIAL_APPEAL_COMMITTEE' &&
    caseDetail.currentStatus === 'UNDER_INVESTIGATION' &&
    reports.length > 0;
  const evidenceDocuments = caseDetail.documents.filter(
    (document) => document.documentType === 'EVIDENCE',
  );
  const histories = [...caseDetail.histories].sort(
    (a, b) => new Date(a.activityDate).getTime() - new Date(b.activityDate).getTime(),
  );

  return (
    <PageContainer
      breadcrumbs={breadcrumbs}
      title={caseDetail.caseNumber}
      description={`${caseDetail.category.name} · ${caseDetail.department.name}`}
      maxWidth="2xl"
      actions={
        <>
          <Button variant="outline" onClick={() => router.push('/iac')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Queue
          </Button>
          {editable && (
            <Button
              onClick={() => setForwardOpen(true)}
              disabled={!canForward}
              title={
                canForward
                  ? undefined
                  : 'Save at least one investigation report before forwarding.'
              }
            >
              Forward to Department
            </Button>
          )}
        </>
      }
    >
      {feedback && (
        <Alert
          variant={feedback.variant}
          title={feedback.title}
          className="mb-5"
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      {isLoading && review && (
        <p role="status" className="mb-4 text-sm text-slate-500">
          Refreshing case…
        </p>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <div className="grid min-w-0 content-start gap-5">
          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Current status
                </p>
                <span className="mt-2 inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
                  {formatStatus(caseDetail.currentStatus)}
                </span>
              </div>
              <ShieldCheck className="h-6 w-6 text-brand-600" aria-hidden="true" />
            </div>
            <h2 className="mt-5 break-words font-display text-xl font-bold text-slate-900">
              {caseDetail.title}
            </h2>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
              {caseDetail.description}
            </p>
          </section>

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Investigation reports
            </h2>
            {reports.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No investigation report has been recorded yet.
              </p>
            ) : (
              <div className="mt-4 grid gap-4">
                {reports.map((report) => (
                  <article key={report.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">Investigation report</p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(report.reportDate)}
                      </p>
                    </div>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      Prepared by account {report.preparedById}
                    </p>
                    <h3 className="mt-4 text-sm font-semibold text-slate-800">Summary</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {report.summary}
                    </p>
                    <h3 className="mt-4 text-sm font-semibold text-slate-800">Findings</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {report.findings}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {editable && (
            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Prepare investigation report
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Save a report before forwarding this case to its department.
              </p>
              <div className="mt-5">
                <ReportForm
                  caseId={caseDetail.id}
                  onSaved={() => {
                    setFeedback({
                      variant: 'success',
                      title: 'Report saved',
                      message: 'The investigation report was recorded successfully.',
                    });
                    setLoadAttempt((attempt) => attempt + 1);
                  }}
                  onError={(message) =>
                    setFeedback({
                      variant: 'error',
                      title: 'Could not save report',
                      message,
                    })
                  }
                />
              </div>
            </section>
          )}

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">Case history</h2>
            </div>
            {histories.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No case history is available.</p>
            ) : (
              <ol className="mt-5 grid gap-0">
                {histories.map((history, index) => (
                  <li
                    key={history.id}
                    className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-3 pb-5 last:pb-0"
                  >
                    {index < histories.length - 1 && (
                      <span
                        className="absolute bottom-0 left-[7px] top-4 w-px bg-slate-200"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className="relative mt-1 h-4 w-4 rounded-full border-2 border-brand-500 bg-surface"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {history.activityDescription}
                      </p>
                      <p className="mt-1 break-all text-xs text-slate-500">
                        {formatStatus(history.newStatus)} · {formatDateTime(history.activityDate)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="grid min-w-0 grid-cols-1 content-start gap-5">
          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-base font-bold text-slate-900">Case information</h2>
            <dl className="mt-4 grid gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Student</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {caseDetail.student.fullName}
                </dd>
                {caseDetail.student.studentIdNumber && (
                  <dd className="mt-0.5 text-xs text-slate-600">
                    ID: {caseDetail.student.studentIdNumber}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-xs text-slate-500">Department</dt>
                <dd className="mt-1 text-slate-800">{caseDetail.department.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Category</dt>
                <dd className="mt-1 text-slate-800">{caseDetail.category.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Submitted</dt>
                <dd className="mt-1 text-slate-800">
                  {formatDateTime(caseDetail.submissionDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned stage</dt>
                <dd className="mt-1 text-slate-800">{formatStatus(caseDetail.currentLevel)}</dd>
              </div>
            </dl>
          </section>

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Submitted evidence
            </h2>
            {evidenceDocuments.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No supporting evidence documents are available.
              </p>
            ) : (
              <div className="mt-3 grid min-w-0 grid-cols-1 gap-2">
                {evidenceDocuments.map((document) => (
                  <div
                    key={document.id}
                    className="min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 p-3"
                  >
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                      <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                      <span className="min-w-0 flex-1 break-all sm:truncate" title={document.fileName}>{document.fileName}</span>
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      {document.mimeType} · {formatFileSize(document.fileSizeBytes)}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      Uploaded {formatDateTime(document.uploadDate)}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      disabled={downloadingId === document.id}
                      isLoading={downloadingId === document.id}
                      loadingText="Preparing"
                      onClick={() => void downloadEvidence(document.id)}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download securely
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {caseDetail.decisions.length > 0 && (
            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                Previous decisions
              </h2>
              <div className="mt-3 grid gap-3">
                {caseDetail.decisions.map((decision) => (
                  <article key={decision.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {formatStatus(decision.outcome)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(decision.decisionDate)}
                      </p>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                      {decision.description}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      Authority: {formatStatus(decision.authorityLevel)}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      <Modal
        isOpen={forwardOpen}
        onClose={() => {
          if (!isForwarding) setForwardOpen(false);
        }}
        title="Forward case to Department?"
        description="This action moves the case to the department selected by the student."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setForwardOpen(false)}
              disabled={isForwarding}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void forwardCase()}
              isLoading={isForwarding}
              loadingText="Forwarding"
            >
              Confirm forwarding
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-700">
          Forward <strong>{caseDetail.caseNumber}</strong> and its investigation reports to{' '}
          <strong>{caseDetail.department.name}</strong>? The backend will record the workflow
          update and notify the student.
        </p>
      </Modal>
    </PageContainer>
  );
}
