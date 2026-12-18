'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, PageLoadingSkeleton } from '@/components/ui';
import { CourtReferralPanel } from '@/components/court/CourtReferralPanel';
import { useAuth } from '@/hooks/useAuth';
import { getAuthorityCaseReview } from '@/lib/authority';
import type { CaseDetail } from '@/types/case';

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function CourtReferralPageView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: caseId } = use(params);
  const { user } = useAuth();
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    void getAuthorityCaseReview(caseId)
      .then((response) => {
        if (!active) return;
        setCaseDetail(response.caseDetail);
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
    return <PageLoadingSkeleton label="Loading external Court referral" />;
  }

  if (!caseDetail) {
    return (
      <PageContainer title="External Court referral">
        <Alert variant="error" title="Case unavailable">
          {loadError ?? 'The case could not be loaded.'}
        </Alert>
      </PageContainer>
    );
  }

  const backHref = `/authority/cases/${caseDetail.id}`;

  if (user?.role !== 'PRESIDENT') {
    return (
      <PageContainer
        title={`${caseDetail.caseNumber} · External Court referral`}
        actions={
          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to case
          </Link>
        }
      >
        <Alert variant="error" title="President access required">
          Only the University President can refer a case to an external Court.
        </Alert>
      </PageContainer>
    );
  }

  return (
    <PageContainer
      title={`${caseDetail.caseNumber} · External Court referral`}
      description="Forward an unresolved President-stage grievance to an external judicial Court or record its external outcome."
      actions={
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to case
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

      <div className="grid gap-5">
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Case overview
              </p>
              <h2 className="mt-2 break-words font-display text-xl font-bold text-slate-900">
                {caseDetail.title}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {caseDetail.student.fullName} · {caseDetail.category.name} ·{' '}
                {caseDetail.department.name}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                {formatStatus(caseDetail.currentStatus)}
              </span>
              <ShieldCheck
                className="h-5 w-5 text-brand-600"
                aria-hidden="true"
              />
            </div>
          </div>
        </section>

        <CourtReferralPanel
          caseId={caseDetail.id}
          caseNumber={caseDetail.caseNumber}
          currentStatus={caseDetail.currentStatus}
          currentLevel={caseDetail.currentLevel}
          userRole={user.role}
          courtReferral={caseDetail.courtReferral}
          courtDocuments={caseDetail.documents.filter(
            (doc) => doc.documentType === 'COURT_DOCUMENT',
          )}
          hasPresidentDecision={caseDetail.decisions.some(
            (decision) => decision.authorityLevel === 'PRESIDENT',
          )}
          onUpdated={({ title, message }) => {
            setFeedback({
              variant: 'success',
              title,
              message,
            });
            setLoadAttempt((attempt) => attempt + 1);
          }}
        />
      </div>
    </PageContainer>
  );
}
