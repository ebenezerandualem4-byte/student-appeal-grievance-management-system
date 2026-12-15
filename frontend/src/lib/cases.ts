import { apiClient } from '@/lib/apiClient';
import type {
  CaseSubmissionPayload,
  GrievanceCategory,
  SignedDocumentDownload,
  SubmittedCase,
  UploadedEvidence,
} from '@/types/case';

export async function getGrievanceCategories() {
  return apiClient<GrievanceCategory[]>('/categories', {
    method: 'GET',
  });
}

export async function submitStudentCase(
  payload: CaseSubmissionPayload,
  idempotencyKey: string,
) {
  return apiClient<SubmittedCase>('/cases', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export async function uploadCaseEvidence(caseId: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);

  return apiClient<UploadedEvidence>(
    `/cases/${encodeURIComponent(caseId)}/documents`,
    {
      method: 'POST',
      body: formData,
    },
  );
}

export async function getCaseEvidenceDownloadUrl(documentId: string) {
  return apiClient<SignedDocumentDownload>(
    `/documents/${encodeURIComponent(documentId)}/download`,
    {
      method: 'GET',
    },
  );
}
