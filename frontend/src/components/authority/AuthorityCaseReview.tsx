'use client';

import { use, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  FileText,
  History,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, Modal, PageLoadingSkeleton } from '@/components/ui';
import { CourtReferralPanel } from '@/components/court/CourtReferralPanel';
import { ApiClientError } from '@/lib/apiClient';
import {
  closeAuthorityCase,
  createAuthorityDecision,
  escalateAuthorityCase,
  getAuthorityCaseReview,
  getCaseEvidenceDownloadUrl,
  uploadAuthorityReport,
} from '@/lib/authority';
import { useAuth } from '@/hooks/useAuth';
import type { CaseDetail } from '@/types/case';
import type { AuthorityInvestigationReport } from '@/types/authority';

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

const roleConfig = {
  COLLEGE: {
    stage: 'COLLEGE',
    statuses: ['ESCALATED_TO_COLLEGE', 'COLLEGE_REVIEW'],
    authorityLabel: 'College',
  },
  ACADEMIC_VICE_PRESIDENT: {
    stage: 'ACADEMIC_VICE_PRESIDENT',
    statuses: ['ESCALATED_TO_AVP', 'AVP_REVIEW'],
    authorityLabel: 'Academic Vice President',
  },
  PRESIDENT: {
    stage: 'PRESIDENT',
    statuses: ['ESCALATED_TO_PRESIDENT', 'PRESIDENT_REVIEW'],
    authorityLabel: 'President',
  },
} as const;

export function AuthorityCaseReview({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: caseId } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [reports, setReports] = useState<AuthorityInvestigationReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const [description, setDescription] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [escalationReason, setEscalationReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSavingDecision, setIsSavingDecision] = useState(false);
  const [isEscalating, setIsEscalating] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [escalationModalOpen, setEscalationModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [selectedReport, setSelectedReport] = useState<File | null>(null);
  const [reportFieldError, setReportFieldError] = useState<string | null>(null);
  const [isUploadingReport, setIsUploadingReport] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    void getAuthorityCaseReview(caseId)
      .then((response) => {
        if (!active) return;
        setCaseDetail(response.caseDetail);
        setReports(response.reports);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'The case could not be loaded.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseId, loadAttempt]);

  if (isLoading && !caseDetail) {
    return <PageLoadingSkeleton label="Loading authority case" />;
  }

  if (!caseDetail) {
    return (
      <PageContainer title="Authority case review">
        <Alert variant="error" title="Unable to open case">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{loadError ?? 'The case details are unavailable.'}</span>
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry
            </button>
          </div>
        </Alert>
      </PageContainer>
    );
  }

  const role =
    user?.role === 'COLLEGE' ||
    user?.role === 'ACADEMIC_VICE_PRESIDENT' ||
    user?.role === 'PRESIDENT'
      ? user.role
      : null;

  if (!role) {
    return (
      <PageContainer title="Authority case review">
        <Alert variant="error" title="Authority access required">
          This page is available only to College, Academic Vice President, and
          President accounts.
        </Alert>
      </PageContainer>
    );
  }

  const config = roleConfig[role];
  const isCurrentAuthority =
    caseDetail.currentLevel === config.stage &&
    (config.statuses as readonly string[]).includes(caseDetail.currentStatus);
  const currentDecision = caseDetail.decisions.find(
    (decision) => decision.authorityLevel === role,
  );
  const isCourtWorkflowActive =
    role === 'PRESIDENT' && caseDetail.currentLevel === 'COURT';
  const canRecordDecision =
    isCurrentAuthority && !currentDecision && !caseDetail.courtReferral;
  const canClose =
    isCurrentAuthority && currentDecision?.outcome === 'RESOLVED';
  const canEscalate =
    role !== 'PRESIDENT' &&
    isCurrentAuthority &&
    currentDecision?.outcome === 'UNRESOLVED_ESCALATE';

  const evidenceDocuments = caseDetail.documents.filter(
    (document) => document.documentType === 'EVIDENCE',
  );
  const authorityReports = caseDetail.documents.filter(
    (document) => document.documentType === 'AUTHORITY_REPORT',
  );

  async function submitResolvedDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!description.trim()) {
      errors.description = 'Enter the authority decision explanation.';
    }
    if (description.trim().length > 5000) {
      errors.description = 'Description must be 5,000 characters or fewer.';
    }
    if (recommendation.trim().length > 5000) {
      errors.recommendation =
        'Recommendation must be 5,000 characters or fewer.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSavingDecision(true);
    setFeedback(null);
    try {
      const response = await createAuthorityDecision(caseId, {
        outcome: 'RESOLVED',
        description: description.trim(),
        ...(recommendation.trim()
          ? { recommendation: recommendation.trim() }
          : {}),
      });
      setCaseDetail((current) =>
        current
          ? {
              ...current,
              decisions: [...current.decisions, response.data],
            }
          : current,
      );
      setDescription('');
      setRecommendation('');
      setFeedback({
        variant: 'success',
        title:
          role === 'PRESIDENT'
            ? 'Final decision recorded'
            : 'Resolved decision recorded',
        message:
          role === 'PRESIDENT'
            ? 'The final decision was recorded. Confirm close to finish the case.'
            : 'The resolved decision was recorded. Confirm close to finish this stage.',
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendErrors = error.getFieldErrors();
        if (Object.keys(backendErrors).length > 0) {
          setFieldErrors(backendErrors);
          return;
        }
      }
      setFeedback({
        variant: 'error',
        title: 'Could not record decision',
        message:
          error instanceof Error
            ? error.message
            : 'The decision could not be recorded. Please try again.',
      });
    } finally {
      setIsSavingDecision(false);
    }
  }

  async function submitUnresolvedEscalation() {
    const reason = escalationReason.trim();
    if (!reason) {
      setFieldErrors({
        escalationReason: 'Enter a reason for escalating this case.',
      });
      return;
    }
    if (reason.length > 5000) {
      setFieldErrors({
        escalationReason: 'Reason must be 5,000 characters or fewer.',
      });
      return;
    }
    setFieldErrors({});
    setEscalationModalOpen(true);
  }

  async function escalateCase() {
    setIsEscalating(true);
    setFeedback(null);
    try {
      await createAuthorityDecision(caseId, {
        outcome: 'UNRESOLVED_ESCALATE',
        description: `Unresolved and escalated: ${escalationReason.trim()}`,
      });
      const response = await escalateAuthorityCase(caseId, {
        reason: escalationReason.trim(),
      });
      setCaseDetail((current) =>
        current
          ? {
              ...current,
              currentStatus: response.data.case.currentStatus,
              currentLevel: response.data.case.currentLevel,
            }
          : current,
      );
      setEscalationModalOpen(false);
      setFeedback({
        variant: 'success',
        title: 'Case escalated',
        message: `${response.data.case.caseNumber} was escalated to the next authority.`,
      });
      setLoadAttempt((attempt) => attempt + 1);
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not escalate case',
        message:
          error instanceof Error
            ? error.message
            : 'The case could not be escalated. Please try again.',
      });
    } finally {
      setIsEscalating(false);
    }
  }

  async function closeCase() {
    setIsClosing(true);
    setFeedback(null);
    try {
      const response = await closeAuthorityCase(caseId);
      setCaseDetail((current) =>
        current
          ? {
              ...current,
              currentStatus: response.data.case.currentStatus,
              currentLevel: response.data.case.currentLevel,
              closedAt: response.data.case.closedAt,
            }
          : current,
      );
      setCloseModalOpen(false);
      setFeedback({
        variant: 'success',
        title: 'Case closed',
        message: `${response.data.case.caseNumber} was resolved and closed.`,
      });
      setLoadAttempt((attempt) => attempt + 1);
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not close case',
        message:
          error instanceof Error
            ? error.message
            : 'The case could not be closed. Please try again.',
      });
    } finally {
      setIsClosing(false);
    }
  }

  async function downloadDocument(documentId: string) {
    setDownloadingId(documentId);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      window.open(response.data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not download document',
        message:
          error instanceof Error
            ? error.message
            : 'The secure document link could not be created.',
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function uploadReport() {
    if (!selectedReport) {
      setReportFieldError('Select a PDF, JPEG, or PNG file.');
      return;
    }
    if (
      !['application/pdf', 'image/jpeg', 'image/png'].includes(
        selectedReport.type,
      )
    ) {
      setReportFieldError('Only PDF, JPEG, and PNG files are allowed.');
      return;
    }
    if (selectedReport.size > 10 * 1024 * 1024) {
      setReportFieldError('The authority report must be 10 MB or smaller.');
      return;
    }

    setReportFieldError(null);
    setIsUploadingReport(true);
    setFeedback(null);
    try {
      const response = await uploadAuthorityReport(caseId, selectedReport);
      setCaseDetail((current) =>
        current
          ? {
              ...current,
              documents: [...current.documents, response.data],
            }
          : current,
      );
      setSelectedReport(null);
      setFeedback({
        variant: 'success',
        title: 'Authority report uploaded',
        message: `${response.data.fileName} was attached to the case.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not upload authority report',
        message:
          error instanceof Error
            ? error.message
            : 'The authority report could not be uploaded.',
      });
    } finally {
      setIsUploadingReport(false);
    }
  }

  return (
    <PageContainer
      title={`Case ${caseDetail.caseNumber}`}
      description={`Review the complete case history and record a ${config.authorityLabel} decision.`}
      actions={
        <Link
          href="/authority/cases"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to queue
        </Link>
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

      {!isCurrentAuthority && !isCourtWorkflowActive && (
        <Alert variant="info" title="Read-only case view" className="mb-5">
          This case is no longer assigned to {config.authorityLabel}. It may have
          been escalated or closed. Decision and upload actions are disabled;
          the complete history remains available below.
        </Alert>
      )}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 content-start gap-5">
          <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Current stage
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

          <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              IAC investigation reports
            </h2>
            {reports.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No investigation report is available.
              </p>
            ) : (
              <div className="mt-4 grid gap-4">
                {reports.map((report) => (
                  <article
                    key={report.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <p className="text-xs text-slate-500">
                      Recorded {formatDateTime(report.reportDate)}
                    </p>
                    <h3 className="mt-3 text-sm font-semibold text-slate-800">
                      Summary
                    </h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {report.summary}
                    </p>
                    <h3 className="mt-4 text-sm font-semibold text-slate-800">
                      Findings
                    </h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {report.findings}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {canRecordDecision && (
            <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {role === 'PRESIDENT'
                  ? 'Final university decision'
                  : `${config.authorityLabel} decision`}
              </h2>
              {role === 'PRESIDENT' ? (
                <form
                  className="mt-5 grid gap-4"
                  onSubmit={(event) => void submitResolvedDecision(event)}
                >
                  <DecisionFields
                    description={description}
                    setDescription={setDescription}
                    recommendation={recommendation}
                    setRecommendation={setRecommendation}
                    fieldErrors={fieldErrors}
                    isSaving={isSavingDecision}
                    resolvedButtonLabel="Record final resolved decision"
                    extraAction={
                      <Button
                        type="button"
                        disabled={isSavingDecision}
                        onClick={() =>
                          router.push(
                            `/authority/cases/${caseDetail.id}/court-referral`,
                          )
                        }
                      >
                        Forward to External Court
                      </Button>
                    }
                  />
                </form>
              ) : (
                <AuthorityDecisionForm
                  description={description}
                  setDescription={setDescription}
                  recommendation={recommendation}
                  setRecommendation={setRecommendation}
                  escalationReason={escalationReason}
                  setEscalationReason={setEscalationReason}
                  fieldErrors={fieldErrors}
                  isSavingDecision={isSavingDecision}
                  onResolved={(event) => void submitResolvedDecision(event)}
                  onUnresolved={() => void submitUnresolvedEscalation()}
                />
              )}
            </section>
          )}

          {canClose && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Close resolved case
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                The resolved decision is recorded. Confirm closure to finish the
                university workflow.
              </p>
              <Button className="mt-4" onClick={() => setCloseModalOpen(true)}>
                Close case
              </Button>
            </section>
          )}

          {caseDetail.courtReferral && (
            <CourtReferralPanel
              caseId={caseDetail.id}
              caseNumber={caseDetail.caseNumber}
              currentStatus={caseDetail.currentStatus}
              currentLevel={caseDetail.currentLevel}
              userRole={role}
              courtReferral={caseDetail.courtReferral}
              courtDocuments={caseDetail.documents.filter(
                (doc) => doc.documentType === 'COURT_DOCUMENT',
              )}
              hasPresidentDecision={Boolean(currentDecision)}
              onUpdated={({ title, message }) => {
                setFeedback({
                  variant: 'success',
                  title,
                  message,
                });
                setLoadAttempt((attempt) => attempt + 1);
              }}
            />
          )}

          {canEscalate && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Escalation recorded
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                The unresolved decision is recorded. Confirm the escalation reason
                to move the case to the next authority.
              </p>
              <div className="mt-4">
                <label htmlFor="existing-escalation-reason" className="text-sm font-semibold text-slate-700">
                  Escalation reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="existing-escalation-reason"
                  rows={4}
                  maxLength={5000}
                  value={escalationReason}
                  onChange={(event) => setEscalationReason(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
              </div>
              <Button
                variant="secondary"
                className="mt-3"
                isLoading={isEscalating}
                loadingText="Escalating"
                onClick={() => void submitUnresolvedEscalation()}
              >
                Escalate case
              </Button>
            </section>
          )}

          {caseDetail.decisions.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Previous decisions
              </h2>
              <div className="mt-4 grid gap-3">
                {caseDetail.decisions.map((decision) => (
                  <article
                    key={decision.id}
                    className="rounded-lg border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {formatStatus(decision.outcome)} ·{' '}
                        {formatStatus(decision.authorityLevel)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(decision.decisionDate)}
                      </p>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {decision.description}
                    </p>
                    {decision.recommendation && (
                      <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                        <strong>Recommendation:</strong> {decision.recommendation}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Case timeline
              </h2>
            </div>
            {caseDetail.histories.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No case history is available.
              </p>
            ) : (
              <ol className="mt-5 grid gap-0">
                {caseDetail.histories.map((history, index) => (
                  <li
                    key={history.id}
                    className="relative grid grid-cols-[20px_1fr] gap-3 pb-5 last:pb-0"
                  >
                    {index < caseDetail.histories.length - 1 && (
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
                      <p className="mt-1 text-xs text-slate-500">
                        {formatStatus(history.newStatus)} ·{' '}
                        {formatDateTime(history.activityDate)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="grid min-w-0 content-start gap-5">
          <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Case information
            </h2>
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
                <dd className="mt-1 text-slate-800">
                  {caseDetail.department.name}
                </dd>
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
            </dl>
          </section>

          {isCurrentAuthority && (
            <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                Upload authority report
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                PDF, JPEG, or PNG. Maximum 10 MB.
              </p>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(event) => {
                  setSelectedReport(event.target.files?.[0] ?? null);
                  setReportFieldError(null);
                }}
                className="mt-3 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-700"
              />
              {selectedReport && (
                <p className="mt-2 text-xs text-slate-600">
                  {selectedReport.name} · {formatFileSize(selectedReport.size)}
                </p>
              )}
              {reportFieldError && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-600">
                  {reportFieldError}
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="mt-3 w-full"
                disabled={!selectedReport || isUploadingReport}
                isLoading={isUploadingReport}
                loadingText="Uploading"
                onClick={() => void uploadReport()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload report
              </Button>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Supporting documents
            </h2>
            {[...authorityReports, ...evidenceDocuments].length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No documents are available.
              </p>
            ) : (
              <div className="mt-3 grid gap-2">
                {[...authorityReports, ...evidenceDocuments].map((document) => (
                  <div
                    key={document.id}
                    className="min-w-0 rounded-lg border border-slate-200 p-3"
                  >
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                      <FileText
                        className="h-4 w-4 shrink-0 text-brand-600"
                        aria-hidden="true"
                      />
                      <span className="truncate">{document.fileName}</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {document.documentType === 'AUTHORITY_REPORT'
                        ? 'Authority report'
                        : 'Evidence'}{' '}
                      · {formatFileSize(document.fileSizeBytes)}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      disabled={downloadingId === document.id}
                      isLoading={downloadingId === document.id}
                      loadingText="Preparing"
                      onClick={() => void downloadDocument(document.id)}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download securely
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <Modal
        isOpen={closeModalOpen}
        onClose={() => {
          if (!isClosing) setCloseModalOpen(false);
        }}
        title="Close resolved case?"
        description="This action closes the case after the current authority's resolved decision."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCloseModalOpen(false)}
              disabled={isClosing}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void closeCase()}
              isLoading={isClosing}
              loadingText="Closing"
            >
              Confirm close
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-700">
          Close <strong>{caseDetail.caseNumber}</strong> as resolved?
        </p>
      </Modal>

      <Modal
        isOpen={escalationModalOpen}
        onClose={() => {
          if (!isEscalating) setEscalationModalOpen(false);
        }}
        title="Escalate case?"
        description="The target authority is set automatically by the workflow hierarchy."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setEscalationModalOpen(false)}
              disabled={isEscalating}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              onClick={() => void escalateCase()}
              isLoading={isEscalating}
              loadingText="Escalating"
            >
              Confirm escalation
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-700">
          Escalate <strong>{caseDetail.caseNumber}</strong> to the next authority?
        </p>
        <blockquote className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          {escalationReason}
        </blockquote>
      </Modal>
    </PageContainer>
  );
}

interface DecisionFieldsProps {
  description: string;
  setDescription: (value: string) => void;
  recommendation: string;
  setRecommendation: (value: string) => void;
  fieldErrors: Record<string, string>;
  isSaving: boolean;
  resolvedButtonLabel: string;
  extraAction?: ReactNode;
}

function DecisionFields({
  description,
  setDescription,
  recommendation,
  setRecommendation,
  fieldErrors,
  isSaving,
  resolvedButtonLabel,
  extraAction,
}: DecisionFieldsProps) {
  return (
    <>
      <div>
        <label
          htmlFor="authority-description"
          className="text-sm font-semibold text-slate-700"
        >
          Decision explanation <span className="text-red-600">*</span>
        </label>
        <textarea
          id="authority-description"
          required
          maxLength={5000}
          rows={5}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={Boolean(fieldErrors.description)}
          className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
            fieldErrors.description
              ? 'border-red-500 focus:ring-red-100'
              : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
          }`}
        />
        {fieldErrors.description && (
          <p role="alert" className="mt-1 text-xs font-medium text-red-600">
            {fieldErrors.description}
          </p>
        )}
        <p className="mt-1 text-right text-xs text-slate-500">
          {description.length}/5000
        </p>
      </div>
      <div>
        <label
          htmlFor="authority-recommendation"
          className="text-sm font-semibold text-slate-700"
        >
          Recommendation{' '}
          <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <textarea
          id="authority-recommendation"
          maxLength={5000}
          rows={3}
          value={recommendation}
          onChange={(event) => setRecommendation(event.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
        />
        <p className="mt-1 text-right text-xs text-slate-500">
          {recommendation.length}/5000
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          isLoading={isSaving}
          loadingText="Recording decision"
        >
          {resolvedButtonLabel}
        </Button>
        {extraAction}
      </div>
    </>
  );
}

interface AuthorityDecisionFormProps {
  description: string;
  setDescription: (value: string) => void;
  recommendation: string;
  setRecommendation: (value: string) => void;
  escalationReason: string;
  setEscalationReason: (value: string) => void;
  fieldErrors: Record<string, string>;
  isSavingDecision: boolean;
  onResolved: (event: FormEvent<HTMLFormElement>) => void;
  onUnresolved: () => void;
}

function AuthorityDecisionForm({
  description,
  setDescription,
  recommendation,
  setRecommendation,
  escalationReason,
  setEscalationReason,
  fieldErrors,
  isSavingDecision,
  onResolved,
  onUnresolved,
}: AuthorityDecisionFormProps) {
  const [choice, setChoice] = useState<'RESOLVED' | 'UNRESOLVED'>('RESOLVED');

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setChoice('RESOLVED')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            choice === 'RESOLVED'
              ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-100'
              : 'border-slate-200 hover:border-brand-300'
          }`}
        >
          <span className="block text-sm font-semibold text-slate-900">
            Resolved
          </span>
          <span className="mt-1 block text-xs leading-5 text-slate-600">
            Record a reasoned decision and close the case.
          </span>
        </button>
        <button
          type="button"
          onClick={() => setChoice('UNRESOLVED')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            choice === 'UNRESOLVED'
              ? 'border-amber-600 bg-amber-50 ring-2 ring-amber-100'
              : 'border-slate-200 hover:border-amber-300'
          }`}
        >
          <span className="block text-sm font-semibold text-slate-900">
            Unresolved
          </span>
          <span className="mt-1 block text-xs leading-5 text-slate-600">
            Record the unresolved outcome and escalate to the next authority.
          </span>
        </button>
      </div>

      {choice === 'RESOLVED' ? (
        <form
          className="grid gap-4"
          onSubmit={(event) => onResolved(event)}
        >
          <DecisionFields
            description={description}
            setDescription={setDescription}
            recommendation={recommendation}
            setRecommendation={setRecommendation}
            fieldErrors={fieldErrors}
            isSaving={isSavingDecision}
            resolvedButtonLabel="Record resolved decision"
          />
        </form>
      ) : (
        <div className="grid gap-4">
          <div>
            <label
              htmlFor="authority-escalation-reason"
              className="text-sm font-semibold text-slate-700"
            >
              Escalation reason <span className="text-red-600">*</span>
            </label>
            <textarea
              id="authority-escalation-reason"
              required
              maxLength={5000}
              rows={5}
              value={escalationReason}
              onChange={(event) => setEscalationReason(event.target.value)}
              aria-invalid={Boolean(fieldErrors.escalationReason)}
              className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                fieldErrors.escalationReason
                  ? 'border-red-500 focus:ring-red-100'
                  : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
              }`}
            />
            {fieldErrors.escalationReason && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.escalationReason}
              </p>
            )}
            <p className="mt-1 text-right text-xs text-slate-500">
              {escalationReason.length}/5000
            </p>
          </div>
          <div>
            <Button variant="secondary" onClick={onUnresolved}>
              Escalate case
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
