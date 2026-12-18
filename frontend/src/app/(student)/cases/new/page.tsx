'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Info,
  Paperclip,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, LoadingScreen, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError, getUserFacingApiError } from '@/lib/apiClient';
import {
  getGrievanceCategories,
  getCaseEvidenceDownloadUrl,
  submitStudentCase,
  uploadCaseEvidence,
} from '@/lib/cases';
import { getDepartments } from '@/lib/auth';
import type { Department } from '@/types/auth';
import type {
  CaseSubmissionPayload,
  GrievanceCategory,
  SubmittedCase,
  UploadedEvidence,
} from '@/types/case';

const MIN_DESCRIPTION_LENGTH = 20;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_EVIDENCE_FILES = 5;
const MAX_EVIDENCE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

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

function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function formatFileSize(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function validateEvidenceFiles(files: File[]): string | null {
  if (files.length > MAX_EVIDENCE_FILES) {
    return `Choose no more than ${MAX_EVIDENCE_FILES} evidence files.`;
  }

  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const expectedMimeType = ALLOWED_FILE_TYPES[extension];

    if (!expectedMimeType || (file.type && file.type !== expectedMimeType)) {
      return 'Evidence must be a PDF, JPEG, or PNG file.';
    }

    if (file.size === 0) {
      return `${file.name} is empty. Choose a different file.`;
    }

    if (file.size > MAX_EVIDENCE_SIZE_BYTES) {
      return `${file.name} is larger than the 10 MB limit.`;
    }
  }

  return null;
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
      return getUserFacingApiError(
        error,
        'A secure download could not be started. Please try again.',
      );
  }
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
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [referencesError, setReferencesError] = useState<string | null>(null);
  const [referenceLoadAttempt, setReferenceLoadAttempt] = useState(0);
  const [isLoadingReferences, setIsLoadingReferences] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [submittedCase, setSubmittedCase] = useState<SubmittedCase | null>(null);
  const [evidenceUploadTotal, setEvidenceUploadTotal] = useState(0);
  const [uploadedEvidence, setUploadedEvidence] = useState<UploadedEvidence[]>([]);
  const [failedUploads, setFailedUploads] = useState<FailedUpload[]>([]);
  const [uploadProgress, setUploadProgress] =
    useState<EvidenceUploadProgress | null>(null);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(
    null,
  );
  const [preparedDownload, setPreparedDownload] =
    useState<PreparedDownload | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const submitLock = useRef(false);
  const uploadLock = useRef(false);
  const idempotencyKeys = useRef(new Map<string, string>());

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.replace('/login');
    } else if (user.role !== 'STUDENT') {
      router.replace('/dashboard');
    }
  }, [isAuthLoading, router, user]);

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

  const handleFieldChange =
    (field: FormField) =>
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => {
      const value = event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
      setServerError(null);
    };

  const handleEvidenceChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (files.length === 0) return;

    const nextFiles = [...evidenceFiles, ...files];
    const error = validateEvidenceFiles(nextFiles);
    if (error) {
      setFieldErrors((current) => ({ ...current, evidence: error }));
      return;
    }

    setEvidenceFiles(nextFiles);
    setFieldErrors((current) => ({ ...current, evidence: undefined }));
    setServerError(null);
  };

  const handleRemoveEvidence = (fileIndex: number) => {
    setEvidenceFiles((current) => current.filter((_, index) => index !== fileIndex));
    setFieldErrors((current) => ({ ...current, evidence: undefined }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current || submittedCase) return;

    setServerError(null);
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
    if (Object.keys(errors).length > 0) return;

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

  const handleStartAnotherCase = () => {
    idempotencyKeys.current.clear();
    setValues({ departmentId: '', categoryId: '', description: '' });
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
  };

  return (
    <PageContainer
      maxWidth="xl"
      title="Submit an appeal or grievance"
      description="Tell us what happened. Your submission will be securely recorded and assigned a case number."
    >
      {submittedCase ? (
        <section
          aria-live="polite"
          className="mx-auto max-w-3xl rounded-3xl border border-emerald-200 bg-surface p-6 shadow-sm sm:p-10"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="mt-5 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-700">
              Submission received
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-slate-900 sm:text-4xl">
              Your case is on record
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">
              Keep this case number for your records. Your appeal has been
              submitted to the Initial Appeal Committee.
            </p>
          </div>

          <div className="mx-auto mt-7 max-w-md rounded-2xl border border-brand-200 bg-brand-50 p-5 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
              Case number
            </p>
            <p className="mt-2 break-all font-mono text-2xl font-bold tracking-wide text-slate-900">
              {submittedCase.caseNumber}
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Status: <span className="font-semibold">Submitted</span>
            </p>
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
                    <p className="font-semibold text-slate-800">
                      Uploading evidence
                    </p>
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
                  {uploadedEvidence.length} of {evidenceUploadTotal} supporting
                  file{evidenceUploadTotal === 1 ? '' : 's'} attached.
                </Alert>
              ) : (
                <Alert variant="warning" title="Case submitted; some files need attention">
                  <p>
                    {uploadedEvidence.length} of {evidenceUploadTotal} supporting
                    files uploaded. Your case is already recorded; retry these
                    files without submitting the case again.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {failedUploads.map(({ file, message }) => (
                      <li
                        key={`${file.name}-${file.lastModified}`}
                        className="break-words"
                      >
                        <span className="font-semibold">{file.name}:</span>{' '}
                        {message}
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
                <section className="mt-4 rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-slate-900">
                    Attached evidence
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {uploadedEvidence.map((document) => (
                      <li
                        key={document.id}
                        className="flex min-w-0 flex-col gap-3 rounded-lg bg-page/70 p-3 sm:flex-row sm:items-center"
                      >
                        <FileCheck2
                          className="hidden h-4 w-4 shrink-0 text-brand-700 sm:block"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="break-all text-sm font-medium text-slate-800">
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
                    <Alert
                      variant="error"
                      title="Could not open evidence"
                      className="mt-3"
                    >
                      {downloadError}
                    </Alert>
                  )}
                </section>
              )}
            </div>
          )}

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              type="button"
              onClick={() => router.push('/dashboard')}
              disabled={isSubmitting || isUploadingEvidence}
            >
              Return to dashboard
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleStartAnotherCase}
              disabled={isSubmitting || isUploadingEvidence}
            >
              Submit another case
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,0.75fr)]">
          <section className="min-w-0 rounded-3xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-8">
            <div className="mb-6 flex items-start gap-3">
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

            {referencesError && (
              <Alert variant="error" title="Submission choices unavailable">
                <p>{referencesError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() =>
                    setReferenceLoadAttempt((attempt) => attempt + 1)
                  }
                >
                  Retry loading choices
                </Button>
              </Alert>
            )}

            <FormShell
              className="mt-6"
              onSubmit={handleSubmit}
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
                disabled={
                  isSubmitting ||
                  isLoadingReferences ||
                  Boolean(referencesError) ||
                  categories.length === 0
                }
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="case-description"
                  className="text-sm font-semibold text-slate-700"
                >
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
                    fieldErrors.description
                      ? 'case-description-error'
                      : 'case-description-hint'
                  }
                  placeholder="Explain what happened, when it occurred, and how it affected you. Include the details needed to review your case."
                  className={`w-full resize-y rounded-xl border bg-surface px-3.5 py-3 text-sm leading-6 text-slate-900 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${
                    fieldErrors.description
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100'
                  }`}
                />
                {fieldErrors.description ? (
                  <p
                    id="case-description-error"
                    role="alert"
                    className="text-xs font-medium text-red-600"
                  >
                    {fieldErrors.description}
                  </p>
                ) : (
                  <p
                    id="case-description-hint"
                    className="flex justify-between gap-3 text-xs text-slate-500"
                  >
                    <span>
                      Include relevant facts; avoid passwords or unrelated
                      sensitive information.
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {values.description.length}/{MAX_DESCRIPTION_LENGTH}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="case-evidence"
                  className="text-sm font-semibold text-slate-700"
                >
                  Supporting evidence <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <div className="rounded-2xl border border-dashed border-slate-300 bg-page/70 p-4 sm:p-5">
                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-700 shadow-xs">
                      <Upload className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">
                        Add documents or images that support your case
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        PDF, JPEG, or PNG · up to 10 MB each · maximum five files
                      </p>
                    </div>
                    <label
                      htmlFor="case-evidence"
                      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 ${
                        isSubmitting ? 'pointer-events-none opacity-60' : ''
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
                    disabled={isSubmitting}
                    className="sr-only"
                    aria-describedby={
                      fieldErrors.evidence ? 'case-evidence-error' : undefined
                    }
                  />
                </div>
                {fieldErrors.evidence && (
                  <p
                    id="case-evidence-error"
                    role="alert"
                    className="text-xs font-medium text-red-600"
                  >
                    {fieldErrors.evidence}
                  </p>
                )}
                {evidenceFiles.length > 0 && (
                  <ul className="space-y-2" aria-label="Selected evidence files">
                    {evidenceFiles.map((file, index) => (
                      <li
                        key={`${file.name}-${file.lastModified}-${index}`}
                        className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 px-3 py-2"
                      >
                        <FileCheck2
                          className="h-4 w-4 shrink-0 text-brand-700"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 break-all text-sm text-slate-700">
                          {file.name}
                          <span className="ml-2 text-xs text-slate-500">
                            {formatFileSize(file.size)}
                          </span>
                        </span>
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
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  Your student identity is verified by your signed-in session.
                </p>
                <Button
                  type="submit"
                  size="lg"
                  isLoading={isSubmitting}
                  loadingText={
                    isUploadingEvidence ? 'Uploading evidence...' : 'Submitting...'
                  }
                  disabled={
                    isLoadingReferences ||
                    Boolean(referencesError) ||
                    departments.length === 0 ||
                    categories.length === 0
                  }
                >
                  Submit case
                </Button>
              </div>
            </FormShell>
          </section>

          <aside className="flex flex-col gap-4">
            <section className="rounded-3xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-2 text-brand-700">
                <Info className="h-5 w-5" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Before you submit
                </h2>
              </div>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
                <li>Choose the department and category that best fit your case.</li>
                <li>Explain the issue clearly and include relevant dates or events.</li>
                <li>Attach evidence if you have documents that support your account.</li>
                <li>Save the case number shown after successful submission.</li>
              </ul>
            </section>

            <section className="rounded-3xl border border-brand-200 bg-brand-50 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-700">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  What happens next?
                </h2>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-700">
                The system records your case as submitted and routes it to the
                Initial Appeal Committee. You will receive a confirmation with
                your generated case number.
              </p>
            </section>
          </aside>
        </div>
      )}
    </PageContainer>
  );
}
