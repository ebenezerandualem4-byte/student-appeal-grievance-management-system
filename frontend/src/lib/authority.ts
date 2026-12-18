import { apiClient } from '@/lib/apiClient';
import { getCaseEvidenceDownloadUrl } from '@/lib/cases';
import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
  SignedDocumentDownload,
  UploadedEvidence,
} from '@/types/case';
import type {
  AuthorityCaseReviewData,
  AuthorityCloseResult,
  AuthorityDecision,
  AuthorityDecisionPayload,
  AuthorityEscalationPayload,
  AuthorityEscalationResult,
  AuthorityInvestigationReport,
  AuthorityQueueResult,
} from '@/types/authority';

export async function listAuthorityCases(
  page = 1,
  limit = 10,
  status?: string,
): Promise<AuthorityQueueResult> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (status) params.set('status', status);

  const response = await apiClient<CaseListItem[]>(
    `/cases?${params.toString()}`,
  );
  return {
    items: response.data,
    meta: (response as typeof response & { meta: CaseListMeta }).meta,
  };
}

export async function getAuthorityCaseReview(
  caseId: string,
): Promise<AuthorityCaseReviewData> {
  const [caseResponse, reportsResponse] = await Promise.all([
    apiClient<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`),
    apiClient<AuthorityInvestigationReport[]>(
      `/cases/${encodeURIComponent(caseId)}/investigation-reports`,
    ),
  ]);
  return {
    caseDetail: caseResponse.data,
    reports: reportsResponse.data,
  };
}

export async function createAuthorityDecision(
  caseId: string,
  payload: AuthorityDecisionPayload,
) {
  return apiClient<AuthorityDecision>(
    `/cases/${encodeURIComponent(caseId)}/decisions`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function escalateAuthorityCase(
  caseId: string,
  payload: AuthorityEscalationPayload,
) {
  return apiClient<AuthorityEscalationResult>(
    `/cases/${encodeURIComponent(caseId)}/escalate`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function closeAuthorityCase(caseId: string) {
  return apiClient<AuthorityCloseResult>(
    `/cases/${encodeURIComponent(caseId)}/close`,
    { method: 'POST' },
  );
}

export async function uploadAuthorityReport(
  caseId: string,
  file: File,
) {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient<UploadedEvidence>(
    `/cases/${encodeURIComponent(caseId)}/authority-reports`,
    {
      method: 'POST',
      body: formData,
    },
  );
}

export {
  getCaseEvidenceDownloadUrl,
  type SignedDocumentDownload,
};
