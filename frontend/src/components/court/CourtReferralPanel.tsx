'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import { useState, type FormEvent } from 'react';
import { Scale } from 'lucide-react';
import { Alert, Button } from '@/components/ui';
import { ApiClientError } from '@/lib/apiClient';
import {
  closeCourtReferredCase,
  createCourtReferral,
  recordCourtOutcome,
  uploadCourtDocument,
} from '@/lib/courtReferral';
import type { CaseDocument, CourtReferralRecord } from '@/types/case';
import {
  ConfirmCloseCourtCaseModal,
  ConfirmCourtReferralModal,
} from './CourtReferralModals';
import { CourtReferralSummary } from './CourtReferralSummary';
import { OptionalCourtFilePicker } from './OptionalCourtFilePicker';

const MAX_COURT_TEXT_LENGTH = 5000;
const PRESIDENT_REFERRABLE_STATUSES = [
  'ESCALATED_TO_PRESIDENT',
  'PRESIDENT_REVIEW',
] as const;

export interface CourtReferralPanelProps {
  caseId: string;
  caseNumber: string;
  currentStatus: string;
  currentLevel: string;
  userRole: string;
  courtReferral: CourtReferralRecord | null | undefined;
  courtDocuments?: CaseDocument[];
  hasPresidentDecision?: boolean;
  onUpdated?: (feedback: { title: string; message: string }) => void;
}

/**
 * Staff Court referral & external outcome workflow panel
 * (SRS FR-26, FR-27, BR-10). Supports forwarding to external Court,
 * recording an external outcome, optional Court PDF/image uploads, and
 * closing post-Court cases.
 */
export function CourtReferralPanel({
  caseId,
  caseNumber,
  currentStatus,
  currentLevel,
  userRole,
  courtReferral,
  courtDocuments = [],
  hasPresidentDecision = false,
  onUpdated,
}: CourtReferralPanelProps) {
  const [referralDetails, setReferralDetails] = useState('');
  const [referralError, setReferralError] = useState<string | null>(null);
  const [referralFile, setReferralFile] = useState<File | null>(null);
  const [referralFileError, setReferralFileError] = useState<string | null>(null);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [isReferring, setIsReferring] = useState(false);

  const [courtOutcome, setCourtOutcome] = useState('');
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const [outcomeFile, setOutcomeFile] = useState<File | null>(null);
  const [outcomeFileError, setOutcomeFileError] = useState<string | null>(null);
  const [isRecordingOutcome, setIsRecordingOutcome] = useState(false);

  const [postOutcomeFile, setPostOutcomeFile] = useState<File | null>(null);
  const [postOutcomeFileError, setPostOutcomeFileError] = useState<string | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const canRefer =
    userRole === 'PRESIDENT' &&
    currentLevel === 'PRESIDENT' &&
    (PRESIDENT_REFERRABLE_STATUSES as readonly string[]).includes(
      currentStatus,
    ) &&
    !hasPresidentDecision &&
    !courtReferral;

  const canRecordOutcome =
    (userRole === 'PRESIDENT' || userRole === 'SYSTEM_ADMIN') &&
    currentLevel === 'COURT' &&
    currentStatus === 'REFERRED_TO_COURT' &&
    Boolean(courtReferral) &&
    !courtReferral?.courtOutcome;

  const canClosePostCourt =
    userRole === 'PRESIDENT' &&
    currentLevel === 'COURT' &&
    currentStatus === 'COURT_OUTCOME_RECORDED';

  if (
    !courtReferral &&
    !canRefer &&
    !canRecordOutcome &&
    !canClosePostCourt
  ) {
    return null;
  }

  function notifyCompletion(title: string, message: string) {
    if (onUpdated) {
      onUpdated({ title, message });
      return;
    }
    setFeedback({ variant: 'success', title, message });
  }

  async function tryUploadOptionalFile(file: File): Promise<string | null> {
    try {
      await uploadCourtDocument(caseId, file);
      return null;
    } catch (error) {
      return getUserFacingApiError(error, 'The optional Court file could not be uploaded.');
    }
  }

  function handleOpenReferralModal(event: FormEvent) {
    event.preventDefault();
    const trimmed = referralDetails.trim();
    if (!trimmed) {
      setReferralError('Enter external Court referral details before continuing.');
      return;
    }
    if (trimmed.length > MAX_COURT_TEXT_LENGTH) {
      setReferralError(
        `Referral details must be at most ${MAX_COURT_TEXT_LENGTH} characters.`,
      );
      return;
    }
    if (referralFileError) return;
    setReferralError(null);
    setReferralModalOpen(true);
  }

  async function submitReferral() {
    setIsReferring(true);
    setFeedback(null);
    try {
      await createCourtReferral(caseId, referralDetails.trim());
      const attachmentError = referralFile
        ? await tryUploadOptionalFile(referralFile)
        : null;

      setReferralModalOpen(false);
      setReferralDetails('');
      setReferralFile(null);
      setReferralFileError(null);

      if (attachmentError) {
        onUpdated?.({
          title: 'Case referred to external Court',
          message: `${caseNumber} was referred to Court, but the optional file upload failed: ${attachmentError}`,
        });
        setFeedback({
          variant: 'warning',
          title: 'Referred, but attachment failed',
          message: `${caseNumber} was referred to Court. You can re-upload your optional file below: ${attachmentError}`,
        });
      } else {
        notifyCompletion(
          'Case referred to external Court',
          `${caseNumber} was referred to the external Court.`,
        );
      }
    } catch (error) {
      setReferralModalOpen(false);
      if (error instanceof ApiClientError) {
        const fieldErrors = error.getFieldErrors();
        if (fieldErrors.referralDetails) {
          setReferralError(fieldErrors.referralDetails);
        }
        setFeedback({
          variant: 'error',
          title: 'Could not refer case to Court',
          message: getUserFacingApiError(error, 'The Court action could not be completed. Please try again.'),
        });
      } else {
        setFeedback({
          variant: 'error',
          title: 'Could not refer case to Court',
          message: 'The Court referral could not be recorded. Please try again.',
        });
      }
    } finally {
      setIsReferring(false);
    }
  }

  async function submitCourtOutcome(event: FormEvent) {
    event.preventDefault();
    const trimmed = courtOutcome.trim();
    if (!trimmed) {
      setOutcomeError('Enter the external Court outcome before submitting.');
      return;
    }
    if (trimmed.length > MAX_COURT_TEXT_LENGTH) {
      setOutcomeError(
        `Court outcome must be at most ${MAX_COURT_TEXT_LENGTH} characters.`,
      );
      return;
    }
    if (outcomeFileError) return;

    setIsRecordingOutcome(true);
    setOutcomeError(null);
    setFeedback(null);
    try {
      await recordCourtOutcome(caseId, trimmed);
      const attachmentError = outcomeFile
        ? await tryUploadOptionalFile(outcomeFile)
        : null;

      setCourtOutcome('');
      setOutcomeFile(null);
      setOutcomeFileError(null);

      if (attachmentError) {
        onUpdated?.({
          title: 'Court outcome recorded',
          message: `Outcome saved for ${caseNumber}, but the optional file upload failed: ${attachmentError}`,
        });
        setFeedback({
          variant: 'warning',
          title: 'Outcome saved, attachment failed',
          message: `Outcome was saved. You can re-upload the optional file before closing: ${attachmentError}`,
        });
      } else {
        notifyCompletion(
          'Court outcome recorded',
          `External Court outcome was recorded for ${caseNumber}.`,
        );
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        const fieldErrors = error.getFieldErrors();
        if (fieldErrors.courtOutcome) {
          setOutcomeError(fieldErrors.courtOutcome);
        }
        setFeedback({
          variant: 'error',
          title: 'Could not record Court outcome',
          message: getUserFacingApiError(error, 'The Court action could not be completed. Please try again.'),
        });
      } else {
        setFeedback({
          variant: 'error',
          title: 'Could not record Court outcome',
          message: 'The Court outcome could not be saved. Please try again.',
        });
      }
    } finally {
      setIsRecordingOutcome(false);
    }
  }

  async function submitStandaloneCourtDoc() {
    if (!postOutcomeFile) {
      setPostOutcomeFileError('Select a PDF, JPEG, or PNG file first.');
      return;
    }
    setIsUploadingDoc(true);
    setPostOutcomeFileError(null);
    setFeedback(null);
    const attachmentError = await tryUploadOptionalFile(postOutcomeFile);
    setIsUploadingDoc(false);
    if (attachmentError) {
      setPostOutcomeFileError(attachmentError);
      return;
    }
    setPostOutcomeFile(null);
    notifyCompletion(
      'Court document attached',
      `Attached ${postOutcomeFile.name} to ${caseNumber}.`,
    );
  }

  async function submitPostCourtClosure() {
    setIsClosing(true);
    setFeedback(null);
    try {
      await closeCourtReferredCase(caseId);
      setCloseModalOpen(false);
      notifyCompletion(
        'Case closed',
        `${caseNumber} was closed after recording the external Court outcome.`,
      );
    } catch (error) {
      setCloseModalOpen(false);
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

  return (
    <div className="grid gap-4">
      {feedback && (
        <Alert
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      {courtReferral && (
        <CourtReferralSummary
          courtReferral={courtReferral}
          courtDocuments={courtDocuments}
        />
      )}

      {canRefer && (
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Forward to External Court
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Write the referral details below. Supporting documents or images are
            optional.
          </p>

          <form className="mt-4 grid gap-4" onSubmit={handleOpenReferralModal}>
            <div>
              <label
                htmlFor="court-referral-details"
                className="text-sm font-semibold text-slate-700"
              >
                Referral details <span className="text-red-600">*</span>
              </label>
              <textarea
                id="court-referral-details"
                required
                maxLength={MAX_COURT_TEXT_LENGTH}
                rows={4}
                value={referralDetails}
                placeholder="Summarize why the case is being referred to the external Court and include any relevant reference instructions..."
                onChange={(event) => {
                  setReferralDetails(event.target.value);
                  if (referralError) setReferralError(null);
                }}
                aria-invalid={Boolean(referralError)}
                className={`mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                  referralError
                    ? 'border-red-500 focus:ring-red-100'
                    : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                }`}
              />
              {referralError && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                  {referralError}
                </p>
              )}
              <p className="mt-1 text-right text-xs text-slate-500">
                {referralDetails.length}/{MAX_COURT_TEXT_LENGTH}
              </p>
            </div>

            <OptionalCourtFilePicker
              id="court-referral-file"
              label="Supporting Court referral document or image"
              file={referralFile}
              error={referralFileError}
              disabled={isReferring}
              onChange={(file, error) => {
                setReferralFile(file);
                setReferralFileError(error);
              }}
            />

            <div>
              <Button type="submit">Forward to External Court</Button>
            </div>
          </form>
        </section>
      )}

      {canRecordOutcome && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Record External Court Outcome
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Enter the Court&apos;s externally received ruling or outcome, and
            optionally attach the Court result PDF or image.
          </p>

          <form className="mt-4 grid gap-4" onSubmit={submitCourtOutcome}>
            <div>
              <label
                htmlFor="court-outcome-details"
                className="text-sm font-semibold text-slate-700"
              >
                Court outcome details <span className="text-red-600">*</span>
              </label>
              <textarea
                id="court-outcome-details"
                required
                maxLength={MAX_COURT_TEXT_LENGTH}
                rows={4}
                value={courtOutcome}
                placeholder="Record the external Court ruling, summary, and any reference details received..."
                onChange={(event) => {
                  setCourtOutcome(event.target.value);
                  if (outcomeError) setOutcomeError(null);
                }}
                aria-invalid={Boolean(outcomeError)}
                className={`mt-1.5 w-full rounded-xl border bg-surface px-3.5 py-3 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                  outcomeError
                    ? 'border-red-500 focus:ring-red-100'
                    : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                }`}
              />
              {outcomeError && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                  {outcomeError}
                </p>
              )}
              <p className="mt-1 text-right text-xs text-slate-500">
                {courtOutcome.length}/{MAX_COURT_TEXT_LENGTH}
              </p>
            </div>

            <OptionalCourtFilePicker
              id="court-outcome-file"
              label="Court outcome PDF or image"
              file={outcomeFile}
              error={outcomeFileError}
              disabled={isRecordingOutcome}
              onChange={(file, error) => {
                setOutcomeFile(file);
                setOutcomeFileError(error);
              }}
            />

            <div>
              <Button
                type="submit"
                isLoading={isRecordingOutcome}
                loadingText="Saving outcome..."
              >
                Record Court Outcome
              </Button>
            </div>
          </form>
        </section>
      )}

      {canClosePostCourt && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Close Court-Referred Case
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            The external Court outcome has been recorded. Optionally attach a
            Court PDF or image before closing, or close the case directly.
          </p>

          <div className="mt-4 grid gap-3 rounded-lg border border-emerald-200/80 bg-surface p-4">
            <OptionalCourtFilePicker
              id="post-outcome-court-file"
              label="Attach Court result PDF or image"
              file={postOutcomeFile}
              error={postOutcomeFileError}
              disabled={isUploadingDoc || isClosing}
              onChange={(file, error) => {
                setPostOutcomeFile(file);
                setPostOutcomeFileError(error);
              }}
            />
            {postOutcomeFile && (
              <div>
                <Button
                  variant="outline"
                  isLoading={isUploadingDoc}
                  loadingText="Uploading..."
                  onClick={() => void submitStandaloneCourtDoc()}
                >
                  Upload Court Document
                </Button>
              </div>
            )}
          </div>

          <Button className="mt-4" onClick={() => setCloseModalOpen(true)}>
            Close case
          </Button>
        </section>
      )}

      <ConfirmCourtReferralModal
        isOpen={referralModalOpen}
        caseNumber={caseNumber}
        isSubmitting={isReferring}
        onClose={() => setReferralModalOpen(false)}
        onConfirm={() => void submitReferral()}
      />

      <ConfirmCloseCourtCaseModal
        isOpen={closeModalOpen}
        caseNumber={caseNumber}
        isSubmitting={isClosing}
        onClose={() => setCloseModalOpen(false)}
        onConfirm={() => void submitPostCourtClosure()}
      />
    </div>
  );
}
