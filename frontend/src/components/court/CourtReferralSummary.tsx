'use client';

import { useState } from 'react';
import { Download, FileText, Scale } from 'lucide-react';
import { Alert } from '@/components/ui';
import { ApiClientError } from '@/lib/apiClient';
import { getCaseEvidenceDownloadUrl } from '@/lib/cases';
import type { CaseDocument, CourtReferralRecord } from '@/types/case';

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

export interface CourtReferralSummaryProps {
  courtReferral: CourtReferralRecord;
  courtDocuments?: CaseDocument[];
  title?: string;
}

/**
 * Read-only display of external Court referral details, outcome status,
 * and attached Court PDF/image documents (SRS FR-26, FR-27, BR-10).
 */
export function CourtReferralSummary({
  courtReferral,
  courtDocuments = [],
  title = 'External Court Referral',
}: CourtReferralSummaryProps) {
  const isOutcomeRecorded = Boolean(courtReferral.courtOutcome);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownload(documentId: string) {
    setDownloadingId(documentId);
    setDownloadError(null);
    try {
      const response = await getCaseEvidenceDownloadUrl(documentId);
      window.open(response.data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setDownloadError(
        error instanceof ApiClientError
          ? error.message
          : 'A secure download link could not be created.',
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              {title}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Referred by {courtReferral.referredBy.fullName} ·{' '}
            {formatDateTime(courtReferral.referralDate)}
          </p>
        </div>

        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
            isOutcomeRecorded
              ? 'sagms-alert-success border'
              : 'sagms-alert-warning border'
          }`}
        >
          {isOutcomeRecorded
            ? 'Court Outcome Recorded'
            : 'Pending Court Outcome'}
        </span>
      </div>

      <Alert variant="info" className="mt-4">
        The Court is an external judicial authority outside this system. This
        record tracks referral information and externally received outcomes only.
      </Alert>

      <div className="mt-4 grid gap-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Referral Details
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
            {courtReferral.referralDetails}
          </p>
        </div>

        {isOutcomeRecorded && courtReferral.courtOutcome ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Recorded Court Outcome
              </p>
              {courtReferral.outcomeDate && (
                <p className="text-xs text-slate-500">
                  {formatDateTime(courtReferral.outcomeDate)}
                </p>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">
              {courtReferral.courtOutcome}
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
              External Court Outcome
            </p>
            <p className="mt-1.5 text-sm text-slate-700">
              Pending — no external Court outcome has been recorded yet.
            </p>
          </div>
        )}

        {courtDocuments.length > 0 && (
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Attached Court Documents ({courtDocuments.length})
            </p>
            {downloadError && (
              <Alert
                variant="error"
                className="mt-3"
                onDismiss={() => setDownloadError(null)}
              >
                {downloadError}
              </Alert>
            )}
            <div className="mt-3 grid gap-2">
              {courtDocuments.map((doc) => (
                <button
                  type="button"
                  key={doc.id}
                  onClick={() => void handleDownload(doc.id)}
                  disabled={downloadingId === doc.id}
                  aria-label={`Download Court document ${doc.fileName}`}
                  className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <FileText
                    className="h-4 w-4 shrink-0 text-brand-600"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{doc.fileName}</span>
                  <span className="shrink-0 text-xs font-normal text-slate-500">
                    {formatFileSize(doc.fileSizeBytes)}
                  </span>
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
