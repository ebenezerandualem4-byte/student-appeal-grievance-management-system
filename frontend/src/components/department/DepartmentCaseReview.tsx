'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { use, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  FileText,
  History,
  ShieldCheck,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { useAuth } from '@/hooks/useAuth';
import { getDashboardPathForRole } from '@/lib/auth';
import { Alert, Button, Modal, PageLoadingSkeleton } from '@/components/ui';
import { ApiClientError } from '@/lib/apiClient';
import {
  closeDepartmentCase,
  createDepartmentDecision,
  escalateDepartmentCase,
  getDepartmentCaseReview,
  getCaseEvidenceDownloadUrl,
} from '@/lib/department';
import type { CaseDetail } from '@/types/case';
import type {
  CreateDepartmentDecisionPayload,
  DepartmentDecisionOutcome,
  DepartmentInvestigationReport,
} from '@/types/department';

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

export function DepartmentCaseReview({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: caseId } = use(params);
  const { user } = useAuth();
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [reports, setReports] = useState<DepartmentInvestigationReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const [outcome, setOutcome] =
    useState<DepartmentDecisionOutcome>('RESOLVED');
  const [description, setDescription] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSavingDecision, setIsSavingDecision] = useState(false);

  const [escalationReason, setEscalationReason] = useState('');
  const [escalationError, setEscalationError] = useState<string | null>(null);
  const [isEscalating, setIsEscalating] = useState(false);
  const [escalationModalOpen, setEscalationModalOpen] = useState(false);

  const [isClosing, setIsClosing] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const breadcrumbs = [
    { label: 'Dashboard', href: user ? getDashboardPathForRole(user.role) : '/department' },
    { label: 'Case Queue', href: '/department/cases' },
    { label: caseDetail?.caseNumber ?? 'Case' },
  ];

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    void getDepartmentCaseReview(caseId)
      .then((response) => {
        if (!active) return;
        setCaseDetail(response.caseDetail);
        setReports(response.reports);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          getUserFacingApiError(error, 'The case could not be loaded.'),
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
    return <PageContainer title="Case" breadcrumbs={breadcrumbs}><PageLoadingSkeleton label="Loading department case" /></PageContainer>;
  }

  if (!caseDetail) {
    return (
      <PageContainer title="Department case review" breadcrumbs={breadcrumbs}>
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

  const isDepartmentCase =
    caseDetail.currentLevel === 'DEPARTMENT' &&
    ['FORWARDED_TO_DEPARTMENT', 'DEPARTMENT_REVIEW'].includes(
      caseDetail.currentStatus,
    );
  const departmentDecision = caseDetail.decisions.find(
    (decision) => decision.authorityLevel === 'DEPARTMENT',
  );
  const canRecordDecision = isDepartmentCase && !departmentDecision;
  const canClose =
    isDepartmentCase && departmentDecision?.outcome === 'RESOLVED';
  const canEscalate =
    isDepartmentCase &&
    departmentDecision?.outcome === 'UNRESOLVED_ESCALATE';

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!description.trim()) {
      errors.description = 'Enter the Department decision explanation.';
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
      const payload: CreateDepartmentDecisionPayload = {
        outcome,
        description: description.trim(),
        ...(recommendation.trim()
          ? { recommendation: recommendation.trim() }
          : {}),
      };
      const response = await createDepartmentDecision(caseId, payload);
      setCaseDetail((current) =>
        current
          ? {
              ...current,
              currentStatus: 'DEPARTMENT_REVIEW',
              decisions: [...current.decisions, response.data],
            }
          : current,
      );
      setDescription('');
      setRecommendation('');
      setFieldErrors({});
      setFeedback({
        variant: 'success',
        title: 'Decision recorded',
        message:
          outcome === 'RESOLVED'
            ? 'The resolved decision was recorded. You can now close the case.'
            : 'The unresolved decision was recorded. You can now provide an escalation reason.',
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendErrors = error.getFieldErrors();
        if (Object.keys(backendErrors).length > 0) {
          setFieldErrors(backendErrors);
          return;
        }
        setFeedback({
          variant: 'error',
          title: 'Could not record decision',
          message: getUserFacingApiError(error, 'The decision could not be recorded. Please try again.'),
        });
      } else {
        setFeedback({
          variant: 'error',
          title: 'Could not record decision',
          message: 'The decision could not be recorded. Please try again.',
        });
      }
    } finally {
      setIsSavingDecision(false);
    }
  }

  async function closeCase() {
    setIsClosing(true);
    setFeedback(null);
    try {
      const response = await closeDepartmentCase(caseId);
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
          getUserFacingApiError(error, 'The case could not be closed. Please try again.'),
      });
    } finally {
      setIsClosing(false);
    }
  }

  function openEscalationModal() {
    if (!escalationReason.trim()) {
      setEscalationError('Enter a reason for escalating to the College.');
      return;
    }
    setEscalationError(null);
    setEscalationModalOpen(true);
  }

  async function escalateCase() {
    setIsEscalating(true);
    setFeedback(null);
    try {
      if (!departmentDecision) {
        await createDepartmentDecision(caseId, {
          outcome: 'UNRESOLVED_ESCALATE',
          description: `Escalation to College: ${escalationReason.trim()}`,
        });
      }
      const response = await escalateDepartmentCase(caseId, {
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
        message: `${response.data.case.caseNumber} was escalated to the College.`,
      });
      setLoadAttempt((attempt) => attempt + 1);
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not escalate case',
        message:
          getUserFacingApiError(error, 'The case could not be escalated. Please try again.'),
      });
    } finally {
      setIsEscalating(false);
    }
  }

  async function downloadEvidence(documentId: string) {
    setDownloadingId(documentId);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      window.open(response.data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setFeedback({
        variant: 'error',
        title: 'Could not download evidence',
        message:
          getUserFacingApiError(error, 'The secure evidence link could not be created.'),
      });
    } finally {
      setDownloadingId(null);
    }
  }

  const evidence = caseDetail.documents.filter(
    (document) => document.documentType === 'EVIDENCE',
  );

  return (
    <PageContainer
      breadcrumbs={breadcrumbs}
      title={`Case ${caseDetail.caseNumber}`}
      description="Review IAC findings and supporting evidence before recording a Department decision."
      actions={
        <Link
          href="/department"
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

      {loadError && (
        <Alert variant="error" title="Could not refresh case" className="mb-5">
          {loadError}
        </Alert>
      )}

      {!isDepartmentCase && (
        <Alert variant="info" title="Decision actions unavailable" className="mb-5">
          This case is now in a later stage or is closed. It is read-only; its
          decisions, escalation history, and documents remain available below.
        </Alert>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <div className="grid min-w-0 content-start gap-5">
          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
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
            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Department decision
              </h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setOutcome('RESOLVED')}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    outcome === 'RESOLVED'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-100'
                      : 'border-slate-200 hover:border-brand-300'
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-900">Resolved</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">
                    Record the Department decision and close the case.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOutcome('UNRESOLVED_ESCALATE')}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    outcome === 'UNRESOLVED_ESCALATE'
                      ? 'border-amber-600 bg-amber-50 ring-2 ring-amber-100'
                      : 'border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-900">
                    Unresolved
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">
                    Escalate the case to the College with a reason.
                  </span>
                </button>
              </div>

              {outcome === 'RESOLVED' ? (
                <form
                  className="mt-5 grid gap-4"
                  onSubmit={(event) => void submitDecision(event)}
                >
                  <div>
                    <label htmlFor="decision-description" className="text-sm font-semibold text-slate-700">
                      Decision explanation <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="decision-description"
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
                    <label htmlFor="decision-recommendation" className="text-sm font-semibold text-slate-700">
                      Recommendation <span className="font-normal text-slate-500">(optional)</span>
                    </label>
                    <textarea
                      id="decision-recommendation"
                      maxLength={5000}
                      rows={3}
                      value={recommendation}
                      onChange={(event) => setRecommendation(event.target.value)}
                      aria-invalid={Boolean(fieldErrors.recommendation)}
                      className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                        fieldErrors.recommendation
                          ? 'border-red-500 focus:ring-red-100'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                      }`}
                    />
                    {fieldErrors.recommendation && (
                      <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.recommendation}
                      </p>
                    )}
                    <p className="mt-1 text-right text-xs text-slate-500">
                      {recommendation.length}/5000
                    </p>
                  </div>

                  <div>
                    <Button type="submit" isLoading={isSavingDecision} loadingText="Recording decision">
                      Record resolved decision
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="mt-5 grid gap-4">
                  <div>
                    <label htmlFor="escalation-reason" className="text-sm font-semibold text-slate-700">
                      Escalation reason <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="escalation-reason"
                      required
                      maxLength={5000}
                      rows={5}
                      value={escalationReason}
                      onChange={(event) => {
                        setEscalationReason(event.target.value);
                        if (escalationError) setEscalationError(null);
                      }}
                      aria-invalid={Boolean(escalationError)}
                      className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                        escalationError
                          ? 'border-red-500 focus:ring-red-100'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                      }`}
                    />
                    {escalationError && (
                      <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                        {escalationError}
                      </p>
                    )}
                    <p className="mt-1 text-right text-xs text-slate-500">
                      {escalationReason.length}/5000
                    </p>
                  </div>
                  <div>
                    <Button variant="secondary" onClick={openEscalationModal}>
                      Escalate to College
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}

          {canClose && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Close resolved case
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                The Department decision is resolved. Close the case to finish this workflow.
              </p>
              <Button className="mt-4" onClick={() => setCloseModalOpen(true)}>
                Close case
              </Button>
            </section>
          )}

          {canEscalate && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Escalate unresolved case
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Add the reason and confirm escalation to the College.
              </p>
              <div className="mt-4">
                <label htmlFor="escalation-reason-existing" className="text-sm font-semibold text-slate-700">
                  Escalation reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="escalation-reason-existing"
                  required
                  maxLength={5000}
                  rows={4}
                  value={escalationReason}
                  onChange={(event) => {
                    setEscalationReason(event.target.value);
                    if (escalationError) setEscalationError(null);
                  }}
                  aria-invalid={Boolean(escalationError)}
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                    escalationError
                      ? 'border-red-500 focus:ring-red-100'
                      : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                  }`}
                />
                {escalationError && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                    {escalationError}
                  </p>
                )}
              </div>
              <Button
                variant="secondary"
                className="mt-3"
                isLoading={isEscalating}
                loadingText="Escalating"
                onClick={openEscalationModal}
              >
                Escalate to College
              </Button>
            </section>
          )}

          {caseDetail.decisions.length > 0 && (
            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Previous decisions
              </h2>
              <div className="mt-4 grid gap-3">
                {caseDetail.decisions.map((decision) => (
                  <article key={decision.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {formatStatus(decision.outcome)} · {formatStatus(decision.authorityLevel)}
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

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">Case history</h2>
            </div>
            {caseDetail.histories.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No case history is available.</p>
            ) : (
              <ol className="mt-5 grid gap-0">
                {caseDetail.histories.map((history, index) => (
                  <li
                    key={history.id}
                    className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-3 pb-5 last:pb-0"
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
                <dd className="mt-1 text-slate-800">
                  {formatStatus(caseDetail.currentLevel)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Supporting evidence
            </h2>
            {evidence.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No supporting evidence documents are available.
              </p>
            ) : (
              <div className="mt-3 grid min-w-0 grid-cols-1 gap-2">
                {evidence.map((document) => (
                  <div key={document.id} className="min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 p-3">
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
        </aside>
      </div>

      <Modal
        isOpen={closeModalOpen}
        onClose={() => {
          if (!isClosing) setCloseModalOpen(false);
        }}
        title="Close resolved case?"
        description="This action closes the case after a resolved Department decision."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCloseModalOpen(false)}
              disabled={isClosing}
            >
              Cancel
            </Button>
            <Button onClick={() => void closeCase()} isLoading={isClosing} loadingText="Closing">
              Confirm close
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-700">
          Close <strong>{caseDetail.caseNumber}</strong> as resolved? This is the
          final Department workflow action for this case.
        </p>
      </Modal>

      <Modal
        isOpen={escalationModalOpen}
        onClose={() => {
          if (!isEscalating) setEscalationModalOpen(false);
        }}
        title="Escalate to College?"
        description="The case will move to College review with the reason recorded."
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
          Escalate <strong>{caseDetail.caseNumber}</strong> to the College?
        </p>
        <blockquote className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          {escalationReason}
        </blockquote>
      </Modal>
    </PageContainer>
  );
}
