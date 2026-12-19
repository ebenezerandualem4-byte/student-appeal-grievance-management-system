'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, LoadingScreen, Modal, Select, StatusBadge } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { getDashboardPathForRole, getDepartments } from '@/lib/auth';
import { ApiClientError, getUserFacingApiError } from '@/lib/apiClient';
import { formatFileSize } from '@/lib/caseDisplay';
import {
  getCaseEvidenceDownloadUrl,
  getGrievanceCategories,
  submitStudentCase,
  uploadCaseEvidence,
} from '@/lib/cases';
import type { Department } from '@/types/auth';
import { MAX_EVIDENCE_FILES, validateEvidenceFiles } from '@/lib/validators/case';
import type {
  CaseSubmissionPayload,
  GrievanceCategory,
  SubmittedCase,
  UploadedEvidence,
} from '@/types/case';

const MIN_DESCRIPTION_LENGTH = 20;
const MAX_DESCRIPTION_LENGTH = 5000;

type FormField = keyof CaseSubmissionPayload;
type FieldErrors = Partial<Record<FormField | 'evidence', string>>;

interface FailedUpload {
  file: File;
  message: string;
}

interface EvidenceUploadProgress {
  completed: number;
  total: number;
  currentFile: string | null;
}

interface PreparedDownload {
  documentId: string;
  signedUrl: string;
  expiresInSeconds: number;
}

interface StoredDraft {
  departmentId: string;
  categoryId: string;
  description: string;
  updatedAt: string;
}

function getDraftStorageKey(userId: string): string {
  return `sagms:case-draft:${userId}`;
}

function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return extension === 'jpg' || extension === 'jpeg' || extension === 'png';
}

function getUploadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'The upload could not be completed. Check your connection and retry.';
  }

  switch (error.code) {
    case 'FILE_TOO_LARGE':
      return 'This file exceeds the 10 MB limit.';
    case 'EMPTY_FILE':
      return 'This file is empty. Choose a different file.';
    case 'UNSUPPORTED_FILE_TYPE':
    case 'FILE_TYPE_MISMATCH':
    case 'INVALID_FILE_SIGNATURE':
    case 'FILE_CONTENT_MISMATCH':
      return 'This file is not a valid PDF, JPEG, or PNG.';
    case 'ATTACHMENT_LIMIT_EXCEEDED':
      return 'The maximum of five evidence files has been reached.';
    case 'FILE_REQUIRED':
    case 'INVALID_FILE_METADATA':
    case 'FILE_UPLOAD_ERROR':
      return 'This file could not be uploaded. Check the file and try again.';
    default:
      return getUserFacingApiError(
        error,
        'The upload could not be completed. Check your connection and retry.',
      );
  }
}

async function uploadEvidenceFiles(
  caseId: string,
  files: File[],
  onProgress: (progress: EvidenceUploadProgress) => void,
): Promise<{ uploaded: UploadedEvidence[]; failed: FailedUpload[] }> {
  const uploaded: UploadedEvidence[] = [];
  const failed: FailedUpload[] = [];
  let completed = 0;

  for (const [index, file] of files.entries()) {
    onProgress({ completed, total: files.length, currentFile: file.name });
    try {
      const response = await uploadCaseEvidence(caseId, file);
      uploaded.push(response.data);
    } catch (error) {
      failed.push({ file, message: getUploadErrorMessage(error) });
    }
    completed += 1;
    onProgress({
      completed,
      total: files.length,
      currentFile: files[index + 1]?.name ?? null,
    });
  }

  return { uploaded, failed };
}

function getDownloadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'A secure download could not be started. Please try again.';
  }

  switch (error.code) {
    case 'FORBIDDEN':
      return 'You are not authorized to download this document.';
    case 'DOCUMENT_NOT_FOUND':
    case 'STORAGE_OBJECT_NOT_FOUND':
      return 'This evidence file is no longer available.';
    case 'STORAGE_URL_FAILED':
      return 'A secure download link could not be created. Please try again.';
    default:
      return error.message;
  }
}

function EvidenceFilePreview({ file }: { file: File }) {
  const isImage = isImageFile(file);
  const previewUrl = useMemo(() => (isImage ? URL.createObjectURL(file) : null), [file, isImage]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  if (previewUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={previewUrl}
        alt={`Preview of ${file.name}`}
        className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
      />
    );
  }

  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
      <FileText className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

export default function NewCasePage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [values, setValues] = useState<CaseSubmissionPayload>({
    departmentId: '',
    categoryId: '',
    description: '',
  });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<GrievanceCategory[]>([]);
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [referencesError, setReferencesError] = useState<string | null>(null);
  const [referenceLoadAttempt, setReferenceLoadAttempt] = useState(0);
  const [isLoadingReferences, setIsLoadingReferences] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [submittedCase, setSubmittedCase] = useState<SubmittedCase | null>(null);
  const [evidenceUploadTotal, setEvidenceUploadTotal] = useState(0);
  const [uploadedEvidence, setUploadedEvidence] = useState<UploadedEvidence[]>([]);
  const [failedUploads, setFailedUploads] = useState<FailedUpload[]>([]);
  const [uploadProgress, setUploadProgress] = useState<EvidenceUploadProgress | null>(null);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);
  const [preparedDownload, setPreparedDownload] = useState<PreparedDownload | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [copiedCaseNumber, setCopiedCaseNumber] = useState(false);
  const submitLock = useRef(false);
  const uploadLock = useRef(false);
  const draftHydrated = useRef(false);
  const departmentPrefilled = useRef(false);
  const idempotencyKeys = useRef(new Map<string, string>());
  const dragDepthRef = useRef(0);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.replace('/login');
    } else if (user.role !== 'STUDENT') {
      router.replace('/dashboard');
    }
  }, [isAuthLoading, router, user]);

  // Restore any saved draft once per user session.
  useEffect(() => {
    if (!user || user.role !== 'STUDENT' || draftHydrated.current) return;
    draftHydrated.current = true;

    try {
      const raw = window.localStorage.getItem(getDraftStorageKey(user.id));
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredDraft>;
      if (parsed.departmentId || parsed.categoryId || parsed.description) {
        setValues({
          departmentId: typeof parsed.departmentId === 'string' ? parsed.departmentId : '',
          categoryId: typeof parsed.categoryId === 'string' ? parsed.categoryId : '',
          description: typeof parsed.description === 'string' ? parsed.description : '',
        });
        setDraftRestored(true);
        if (typeof parsed.updatedAt === 'string') setDraftSavedAt(parsed.updatedAt);
      }
    } catch {
      // Ignore corrupt localStorage entries.
    }
  }, [user]);

  // Autosave draft to localStorage while composing.
  useEffect(() => {
    if (!user || user.role !== 'STUDENT' || !draftHydrated.current || submittedCase) return;

    const hasContent = Boolean(values.departmentId || values.categoryId || values.description.trim());
    const storageKey = getDraftStorageKey(user.id);

    if (!hasContent) {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage errors.
      }
      setDraftSavedAt(null);
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        const updatedAt = new Date().toISOString();
        const draft: StoredDraft = { ...values, updatedAt };
        window.localStorage.setItem(storageKey, JSON.stringify(draft));
        setDraftSavedAt(updatedAt);
      } catch {
        // Ignore quota / privacy mode errors.
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [submittedCase, user, values]);

  useEffect(() => {
    if (!user || user.role !== 'STUDENT') return;

    let isCurrent = true;
    setIsLoadingReferences(true);
    setReferencesError(null);
    setDepartments([]);
    setCategories([]);

    Promise.all([getDepartments(), getGrievanceCategories()])
      .then(([departmentResponse, categoryResponse]) => {
        if (!isCurrent) return;
        setDepartments(departmentResponse.data);
        setCategories(categoryResponse.data);

        // Pre-select the student's own department when no draft/selection exists.
        if (!departmentPrefilled.current && user.departmentId) {
          const matchesActive = departmentResponse.data.some(
            (department) => department.id === user.departmentId,
          );
          if (matchesActive) {
            setValues((current) =>
              current.departmentId ? current : { ...current, departmentId: user.departmentId ?? '' },
            );
          }
          departmentPrefilled.current = true;
        }
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setReferencesError(
          getUserFacingApiError(
            error,
            'Could not load active departments and categories. Please try again.',
          ),
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoadingReferences(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [referenceLoadAttempt, user]);

  if (isAuthLoading || !user || user.role !== 'STUDENT') {
    return <LoadingScreen fullPage message="Verifying your student session..." />;
  }

  const selectedDepartment = departments.find((d) => d.id === values.departmentId) ?? null;
  const selectedCategory = categories.find((c) => c.id === values.categoryId) ?? null;
  const remainingSlots = Math.max(0, MAX_EVIDENCE_FILES - evidenceFiles.length);

  const clearDraftStorage = () => {
    try {
      window.localStorage.removeItem(getDraftStorageKey(user.id));
    } catch {
      // Ignore storage errors.
    }
    setDraftSavedAt(null);
    setDraftRestored(false);
  };

  const handleDiscardDraft = () => {
    clearDraftStorage();
    setValues({
      departmentId:
        user.departmentId && departments.some((d) => d.id === user.departmentId)
          ? user.departmentId
          : '',
      categoryId: '',
      description: '',
    });
    setEvidenceFiles([]);
    setFieldErrors({});
    setServerError(null);
  };

  const handleFieldChange =
    (field: FormField) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
      setServerError(null);
    };

  const addEvidenceFiles = (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;

    const nextFiles = [...evidenceFiles, ...incomingFiles];
    const error = validateEvidenceFiles(nextFiles);
    if (error) {
      setFieldErrors((current) => ({ ...current, evidence: error }));
      return;
    }

    setEvidenceFiles(nextFiles);
    setFieldErrors((current) => ({ ...current, evidence: undefined }));
    setServerError(null);
  };

  const handleEvidenceChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    addEvidenceFiles(files);
  };

  const handleDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isSubmitting || remainingSlots === 0) return;
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    if (isSubmitting) return;
    const files = Array.from(event.dataTransfer.files ?? []);
    addEvidenceFiles(files);
  };

  const handleRemoveEvidence = (fileIndex: number) => {
    setEvidenceFiles((current) => current.filter((_, index) => index !== fileIndex));
    setFieldErrors((current) => ({ ...current, evidence: undefined }));
  };

  const validateForm = (): { payload: CaseSubmissionPayload; isValid: boolean } => {
    const payload = {
      departmentId: values.departmentId,
      categoryId: values.categoryId,
      description: values.description.trim(),
    };
    const errors: FieldErrors = {};

    if (!departments.some((department) => department.id === payload.departmentId)) {
      errors.departmentId = 'Select an active department from the list.';
    }
    if (!categories.some((category) => category.id === payload.categoryId)) {
      errors.categoryId = 'Select an active grievance category from the list.';
    }
    if (payload.description.length < MIN_DESCRIPTION_LENGTH) {
      errors.description = `Describe the issue in at least ${MIN_DESCRIPTION_LENGTH} characters.`;
    } else if (payload.description.length > MAX_DESCRIPTION_LENGTH) {
      errors.description = `Description must be no more than ${MAX_DESCRIPTION_LENGTH} characters.`;
    }

    const evidenceError = validateEvidenceFiles(evidenceFiles);
    if (evidenceError) errors.evidence = evidenceError;

    setFieldErrors(errors);
    return { payload, isValid: Object.keys(errors).length === 0 };
  };

  const handleReviewSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current || submittedCase) return;
    setServerError(null);
    const { isValid } = validateForm();
    if (isValid) {
      setIsReviewModalOpen(true);
    }
  };

  const handleConfirmSubmit = async () => {
    if (submitLock.current || submittedCase) return;
    const { payload, isValid } = validateForm();
    if (!isValid) {
      setIsReviewModalOpen(false);
      return;
    }

    setIsReviewModalOpen(false);
    setServerError(null);

    const requestFingerprint = JSON.stringify(payload);
    let idempotencyKey = idempotencyKeys.current.get(requestFingerprint);
    if (!idempotencyKey) {
      idempotencyKey = createIdempotencyKey();
      idempotencyKeys.current.set(requestFingerprint, idempotencyKey);
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const response = await submitStudentCase(payload, idempotencyKey);
      setSubmittedCase(response.data);
      clearDraftStorage();
      setEvidenceUploadTotal(evidenceFiles.length);

      if (evidenceFiles.length > 0) {
        uploadLock.current = true;
        setIsUploadingEvidence(true);
        const result = await uploadEvidenceFiles(
          response.data.id,
          evidenceFiles,
          setUploadProgress,
        );
        setUploadedEvidence(result.uploaded);
        setFailedUploads(result.failed);
      }

      setEvidenceFiles([]);
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendErrors = error.getFieldErrors();
        setFieldErrors({
          departmentId: backendErrors.departmentId,
          categoryId: backendErrors.categoryId,
          description: backendErrors.description,
        });
        setServerError(
          error.code === 'INVALID_DEPARTMENT'
            ? 'That department is no longer available. Reload the choices and try again.'
            : error.code === 'INVALID_CATEGORY'
              ? 'That category is no longer available. Reload the choices and try again.'
              : error.code === 'NETWORK_ERROR'
                ? 'The case service could not be reached. Check your connection and retry; your submission key will be reused safely.'
                : getUserFacingApiError(error, 'Your case could not be submitted. Please try again. If the problem continues, contact support.'),
        );
      } else {
        setServerError(
          'Your case could not be submitted. Please try again. If the problem continues, contact support.',
        );
      }
    } finally {
      submitLock.current = false;
      uploadLock.current = false;
      setIsSubmitting(false);
      setIsUploadingEvidence(false);
      setUploadProgress(null);
    }
  };

  const handleRetryUploads = async () => {
    if (!submittedCase || failedUploads.length === 0 || uploadLock.current) return;

    uploadLock.current = true;
    setIsUploadingEvidence(true);
    try {
      const result = await uploadEvidenceFiles(
        submittedCase.id,
        failedUploads.map(({ file }) => file),
        setUploadProgress,
      );
      setUploadedEvidence((current) => [...current, ...result.uploaded]);
      setFailedUploads(result.failed);
    } finally {
      uploadLock.current = false;
      setIsUploadingEvidence(false);
      setUploadProgress(null);
    }
  };

  const handleDownloadEvidence = async (document: UploadedEvidence) => {
    if (downloadingDocumentId) return;

    setDownloadError(null);
    setPreparedDownload(null);
    setDownloadingDocumentId(document.id);
    try {
      const response = await getCaseEvidenceDownloadUrl(document.id);
      const prepared = {
        documentId: document.id,
        signedUrl: response.data.signedUrl,
        expiresInSeconds: response.data.expiresInSeconds,
      };
      setPreparedDownload(prepared);
      window.setTimeout(() => {
        setPreparedDownload((current) =>
          current?.signedUrl === prepared.signedUrl ? null : current,
        );
      }, response.data.expiresInSeconds * 1000);
    } catch (error) {
      setDownloadError(getDownloadErrorMessage(error));
    } finally {
      setDownloadingDocumentId(null);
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

  const handleStartAnotherCase = () => {
    idempotencyKeys.current.clear();
    clearDraftStorage();
    setValues({
      departmentId:
        user.departmentId && departments.some((d) => d.id === user.departmentId)
          ? user.departmentId
          : '',
      categoryId: '',
      description: '',
    });
    setEvidenceFiles([]);
    setFieldErrors({});
    setServerError(null);
    setSubmittedCase(null);
    setEvidenceUploadTotal(0);
    setUploadedEvidence([]);
    setFailedUploads([]);
    setUploadProgress(null);
    setPreparedDownload(null);
    setDownloadError(null);
    setCopiedCaseNumber(false);
  };

  return (
    <PageContainer
      maxWidth="xl"
      breadcrumbs={[
        { label: 'Dashboard', href: getDashboardPathForRole(user.role) },
        { label: 'My Cases', href: '/cases' },
        { label: 'Submit Appeal' },
      ]}
      title="Submit an appeal or grievance"
      description="Tell us what happened. Your submission will be securely recorded and assigned a case number."
    >
      {submittedCase ? (
        <section
          aria-live="polite"
          className="mx-auto max-w-3xl rounded-3xl border border-emerald-200 bg-surface p-6 shadow-sm sm:p-10"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--status-success-bg)] text-[var(--status-success-fg)]">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="mt-5 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--status-success-fg)]">
              Submission received
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-slate-900 sm:text-4xl">
              Your case is on record
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">
              Keep this case number for your records. Your appeal has been submitted to the Initial Appeal Committee.
            </p>
          </div>

          <div className="mx-auto mt-7 max-w-md rounded-2xl border border-brand-200 bg-brand-50 p-5 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
              Case number
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <p className="break-all font-mono text-2xl font-bold tracking-wide text-slate-900">
                {submittedCase.caseNumber}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyCaseNumber(submittedCase.caseNumber)}
                aria-label="Copy case number"
                title={copiedCaseNumber ? 'Copied!' : 'Copy case number'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-200 bg-surface text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                {copiedCaseNumber ? (
                  <Check className="h-4 w-4 text-[var(--status-success-fg)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {copiedCaseNumber && (
              <p className="mt-1 text-xs font-semibold text-[var(--status-success-fg)]">
                Copied to clipboard
              </p>
            )}
            <div className="mt-3 flex justify-center">
              <StatusBadge status={submittedCase.currentStatus || 'SUBMITTED'} />
            </div>
          </div>

          {evidenceUploadTotal > 0 && (
            <div className="mt-6">
              {isUploadingEvidence && uploadProgress ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-brand-200 bg-brand-50 p-4"
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <p className="font-semibold text-slate-800">Uploading evidence</p>
                    <p className="shrink-0 tabular-nums text-slate-600">
                      {uploadProgress.completed} of {uploadProgress.total} files
                    </p>
                  </div>
                  {uploadProgress.currentFile && (
                    <p className="mt-1 break-all text-xs text-slate-600">
                      Current file: {uploadProgress.currentFile}
                    </p>
                  )}
                  <div
                    role="progressbar"
                    aria-label="Evidence upload progress"
                    aria-valuemin={0}
                    aria-valuemax={uploadProgress.total}
                    aria-valuenow={uploadProgress.completed}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-brand-100"
                  >
                    <div
                      className="h-full rounded-full bg-brand-600 transition-[width]"
                      style={{
                        width: `${(uploadProgress.completed / uploadProgress.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ) : failedUploads.length === 0 ? (
                <Alert variant="success" title="Evidence uploaded">
                  {uploadedEvidence.length} of {evidenceUploadTotal} supporting file
                  {evidenceUploadTotal === 1 ? '' : 's'} attached.
                </Alert>
              ) : (
                <Alert variant="warning" title="Case submitted; some files need attention">
                  <p>
                    {uploadedEvidence.length} of {evidenceUploadTotal} supporting files uploaded.
                    Your case is already recorded; retry these files without submitting the case again.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {failedUploads.map(({ file, message }) => (
                      <li key={`${file.name}-${file.lastModified}`} className="min-w-0 break-all">
                        <span className="font-semibold">{file.name}:</span> {message}
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-4"
                    isLoading={isUploadingEvidence}
                    loadingText="Retrying uploads..."
                    onClick={handleRetryUploads}
                  >
                    Retry failed uploads
                  </Button>
                </Alert>
              )}

              {uploadedEvidence.length > 0 && (
                <section className="mt-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-slate-900">Attached evidence</h3>
                  <ul className="mt-3 space-y-2">
                    {uploadedEvidence.map((document) => (
                      <li
                        key={document.id}
                        className="flex min-w-0 max-w-full flex-col gap-3 overflow-hidden rounded-lg bg-page/70 p-3 sm:flex-row sm:items-center"
                      >
                        <FileCheck2
                          className="hidden h-4 w-4 shrink-0 text-brand-700 sm:block"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <p
                            className="break-all text-sm font-medium text-slate-800 sm:truncate"
                            title={document.fileName}
                          >
                            {document.fileName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatFileSize(document.fileSizeBytes)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            isLoading={downloadingDocumentId === document.id}
                            loadingText="Preparing..."
                            disabled={Boolean(downloadingDocumentId)}
                            onClick={() => handleDownloadEvidence(document)}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            Get secure link
                          </Button>
                          {preparedDownload?.documentId === document.id && (
                            <a
                              href={preparedDownload.signedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-action px-3.5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-action-hover"
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                              Open file
                              <span className="sr-only">
                                (link expires in {preparedDownload.expiresInSeconds} seconds)
                              </span>
                            </a>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {downloadError && (
                    <Alert variant="error" title="Could not open evidence" className="mt-3">
                      {downloadError}
                    </Alert>
                  )}
                </section>
              )}
            </div>
          )}

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href={`/cases/${submittedCase.id}`}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-action px-5 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              Track this case
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/dashboard')}
              disabled={isSubmitting || isUploadingEvidence}
            >
              Return to dashboard
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleStartAnotherCase}
              disabled={isSubmitting || isUploadingEvidence}
            >
              Submit another case
            </Button>
          </div>
        </section>
      ) : (
        <div className="mx-auto max-w-3xl">
          <section className="min-w-0 rounded-3xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-8">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Case information
                  </h2>
                  <p className="mt-1 text-sm leading-5 text-slate-600">
                    Fields marked with an asterisk are required.
                  </p>
                </div>
              </div>

              {draftSavedAt && (
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-page px-3 py-1 text-xs text-slate-600">
                  <span>{draftRestored ? 'Draft restored' : 'Draft saved locally'}</span>
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-800"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              )}
            </div>

            {referencesError && (
              <Alert variant="error" title="Submission choices unavailable">
                <p>{referencesError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setReferenceLoadAttempt((attempt) => attempt + 1)}
                >
                  Retry loading choices
                </Button>
              </Alert>
            )}

            <FormShell
              className="mt-6"
              onSubmit={handleReviewSubmit}
              serverError={serverError}
              onDismissError={() => setServerError(null)}
            >
              <Select
                label="Department"
                name="departmentId"
                required
                placeholder={
                  isLoadingReferences
                    ? 'Loading departments...'
                    : departments.length > 0
                      ? 'Choose the relevant department'
                      : 'No active departments available'
                }
                options={departments.map((department) => ({
                  value: department.id,
                  label: department.name,
                }))}
                value={values.departmentId}
                onChange={handleFieldChange('departmentId')}
                error={fieldErrors.departmentId}
                hint={
                  user.departmentId && values.departmentId === user.departmentId
                    ? 'Pre-selected from your student profile.'
                    : undefined
                }
                disabled={
                  isSubmitting ||
                  isLoadingReferences ||
                  Boolean(referencesError) ||
                  departments.length === 0
                }
              />

              <Select
                label="Grievance category"
                name="categoryId"
                required
                placeholder={
                  isLoadingReferences
                    ? 'Loading categories...'
                    : categories.length > 0
                      ? 'Choose a category'
                      : 'No active categories available'
                }
                options={categories.map((category) => ({
                  value: category.id,
                  label: category.name,
                }))}
                value={values.categoryId}
                onChange={handleFieldChange('categoryId')}
                error={fieldErrors.categoryId}
                hint={selectedCategory?.description ?? undefined}
                disabled={
                  isSubmitting ||
                  isLoadingReferences ||
                  Boolean(referencesError) ||
                  categories.length === 0
                }
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="case-description" className="text-sm font-semibold text-slate-700">
                  Describe your appeal or grievance
                  <span className="ml-1 text-red-600" aria-hidden="true">
                    *
                  </span>
                </label>
                <textarea
                  id="case-description"
                  name="description"
                  required
                  minLength={MIN_DESCRIPTION_LENGTH}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  rows={7}
                  value={values.description}
                  onChange={handleFieldChange('description')}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description ? 'case-description-error' : 'case-description-hint'
                  }
                  placeholder="Explain what happened, when it occurred, and how it affected you. Include the details needed to review your case."
                  className={`w-full resize-y rounded-xl border bg-surface px-3.5 py-3 text-sm leading-6 text-slate-900 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${
                    fieldErrors.description
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                  }`}
                />
                {fieldErrors.description ? (
                  <p id="case-description-error" role="alert" className="text-xs font-medium text-red-600">
                    {fieldErrors.description}
                  </p>
                ) : (
                  <p id="case-description-hint" className="flex justify-between gap-3 text-xs text-slate-500">
                    <span>
                      Include relevant facts; avoid passwords or unrelated sensitive information.
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {values.description.length}/{MAX_DESCRIPTION_LENGTH}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="case-evidence" className="text-sm font-semibold text-slate-700">
                    Supporting evidence <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <span className="text-xs font-medium tabular-nums text-slate-500">
                    {evidenceFiles.length} / {MAX_EVIDENCE_FILES} files
                  </span>
                </div>

                <div
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`rounded-2xl border-2 border-dashed p-4 transition-colors sm:p-5 ${
                    isDraggingFiles
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-slate-300 bg-page/70'
                  }`}
                >
                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-700 shadow-xs">
                      <Upload className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">
                        {isDraggingFiles
                          ? 'Drop your files here'
                          : 'Drag & drop files or choose from your device'}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        PDF, JPEG, or PNG · up to 10 MB each ·{' '}
                        {remainingSlots > 0
                          ? `${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining`
                          : 'Maximum reached'}
                      </p>
                    </div>
                    <label
                      htmlFor="case-evidence"
                      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 ${
                        isSubmitting || remainingSlots === 0
                          ? 'pointer-events-none opacity-60'
                          : ''
                      }`}
                    >
                      <Paperclip className="h-4 w-4" aria-hidden="true" />
                      Choose files
                    </label>
                  </div>
                  <input
                    id="case-evidence"
                    name="evidence"
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={handleEvidenceChange}
                    disabled={isSubmitting || remainingSlots === 0}
                    className="sr-only"
                    aria-describedby={fieldErrors.evidence ? 'case-evidence-error' : undefined}
                  />
                </div>

                {fieldErrors.evidence && (
                  <p id="case-evidence-error" role="alert" className="break-words text-xs font-medium text-red-600">
                    {fieldErrors.evidence}
                  </p>
                )}

                {evidenceFiles.length > 0 && (
                  <ul className="min-w-0 space-y-2" aria-label="Selected evidence files">
                    {evidenceFiles.map((file, index) => (
                      <li
                        key={`${file.name}-${file.lastModified}-${index}`}
                        className="flex min-w-0 max-w-full items-center gap-3 overflow-hidden rounded-xl border border-slate-200 bg-surface px-3 py-2"
                      >
                        <EvidenceFilePreview file={file} />
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <p
                            className="break-all text-sm font-medium text-slate-800 sm:truncate"
                            title={file.name}
                          >
                            {file.name}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            {isImageFile(file) ? (
                              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {formatFileSize(file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveEvidence(index)}
                          disabled={isSubmitting}
                          aria-label={`Remove ${file.name}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-2 flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success-fg)]"
                    aria-hidden="true"
                  />
                  Your student identity is verified by your signed-in session.
                </p>
                <Button
                  type="submit"
                  size="lg"
                  isLoading={isSubmitting}
                  loadingText={isUploadingEvidence ? 'Uploading evidence...' : 'Submitting...'}
                  disabled={
                    isLoadingReferences ||
                    Boolean(referencesError) ||
                    departments.length === 0 ||
                    categories.length === 0
                  }
                >
                  Review &amp; submit
                </Button>
              </div>
            </FormShell>
          </section>

          <Modal
            isOpen={isReviewModalOpen}
            onClose={() => setIsReviewModalOpen(false)}
            size="lg"
            title="Review your submission"
            description="Confirm these details before recording your appeal. You will receive a case number immediately after submitting."
            footer={
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsReviewModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Edit details
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleConfirmSubmit()}
                  isLoading={isSubmitting}
                  loadingText="Submitting..."
                >
                  Confirm &amp; submit
                </Button>
              </>
            }
          >
            <dl className="space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-page/60 p-3">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Department
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {selectedDepartment?.name ?? '—'}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-page/60 p-3">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Category
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {selectedCategory?.name ?? '—'}
                  </dd>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-page/60 p-3">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Description
                </dt>
                <dd className="mt-1 max-h-44 overflow-y-auto whitespace-pre-wrap break-words leading-6 text-slate-800">
                  {values.description.trim()}
                </dd>
              </div>

              <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-page/60 p-3">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Attached evidence ({evidenceFiles.length})
                </dt>
                {evidenceFiles.length === 0 ? (
                  <dd className="mt-1 text-slate-500">No files attached.</dd>
                ) : (
                  <dd className="mt-2 min-w-0">
                    <ul className="min-w-0 space-y-1.5">
                      {evidenceFiles.map((file, index) => (
                        <li
                          key={`${file.name}-${file.lastModified}-${index}`}
                          className="flex min-w-0 max-w-full items-center justify-between gap-3 overflow-hidden text-slate-800"
                        >
                          <span
                            className="min-w-0 flex-1 break-all font-medium sm:truncate"
                            title={file.name}
                          >
                            {file.name}
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">
                            {formatFileSize(file.size)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </dd>
                )}
              </div>
            </dl>
          </Modal>
        </div>
      )}
    </PageContainer>
  );
}
