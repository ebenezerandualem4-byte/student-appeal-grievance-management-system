import { apiClient } from '@/lib/apiClient';
import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
  CaseSubmissionPayload,
  GrievanceCategory,
  SignedDocumentDownload,
  SubmittedCase,
  UploadedEvidence,
} from '@/types/case';

export interface ListCasesResult {
  items: CaseListItem[];
  meta: CaseListMeta;
}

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

export async function listStudentCases(page = 1, limit = 10, status?: string) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (status) params.set('status', status);

  const response = await apiClient<CaseListItem[]>(`/cases?${params.toString()}`, {
    method: 'GET',
  });

  return {
    items: response.data,
    meta: (response as typeof response & { meta: CaseListMeta }).meta,
  } satisfies ListCasesResult;
}

export async function getStudentCaseDetail(caseId: string) {
  return apiClient<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`, {
    method: 'GET',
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
