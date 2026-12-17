import { apiClient } from '@/lib/apiClient';
import { getCaseEvidenceDownloadUrl } from '@/lib/cases';
import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
} from '@/types/case';
import type {
  CreateDepartmentDecisionPayload,
  DepartmentCloseResult,
  DepartmentDecision,
  DepartmentEscalationResult,
  DepartmentInvestigationReport,
  DepartmentQueueResult,
  EscalateDepartmentCasePayload,
} from '@/types/department';

export async function listDepartmentCases(
  page = 1,
  limit = 10,
  status?: string,
): Promise<DepartmentQueueResult> {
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

export async function getDepartmentCaseReview(caseId: string) {
  const [caseResponse, reportsResponse] = await Promise.all([
    apiClient<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`),
    apiClient<DepartmentInvestigationReport[]>(
      `/cases/${encodeURIComponent(caseId)}/investigation-reports`,
    ),
  ]);
  return {
    caseDetail: caseResponse.data,
    reports: reportsResponse.data,
  };
}

export async function createDepartmentDecision(
  caseId: string,
  payload: CreateDepartmentDecisionPayload,
) {
  return apiClient<DepartmentDecision>(
    `/cases/${encodeURIComponent(caseId)}/decisions`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function closeDepartmentCase(caseId: string) {
  return apiClient<DepartmentCloseResult>(
    `/cases/${encodeURIComponent(caseId)}/close`,
    { method: 'POST' },
  );
}

export async function escalateDepartmentCase(
  caseId: string,
  payload: EscalateDepartmentCasePayload,
) {
  return apiClient<DepartmentEscalationResult>(
    `/cases/${encodeURIComponent(caseId)}/escalate`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export { getCaseEvidenceDownloadUrl };
