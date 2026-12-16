import { apiClient } from '@/lib/apiClient';
import { getCaseEvidenceDownloadUrl } from '@/lib/cases';
import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
} from '@/types/case';
import type {
  CreateInvestigationReportPayload,
  ForwardToDepartmentResult,
  IacCaseReviewData,
  IacQueueResult,
  InvestigationReport,
} from '@/types/iac';

export async function listIacCases(
  page = 1,
  limit = 10,
  status?: string,
): Promise<IacQueueResult> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (status) params.set('status', status);

  const response = await apiClient<CaseListItem[]>(`/cases?${params.toString()}`);
  return {
    items: response.data,
    meta: (response as typeof response & { meta: CaseListMeta }).meta,
  };
}

export async function getIacCaseReview(
  caseId: string,
): Promise<IacCaseReviewData> {
  const [caseResponse, reportsResponse] = await Promise.all([
    apiClient<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`),
    apiClient<InvestigationReport[]>(
      `/cases/${encodeURIComponent(caseId)}/investigation-reports`,
    ),
  ]);
  return {
    caseDetail: caseResponse.data,
    reports: reportsResponse.data,
  };
}

export async function createIacInvestigationReport(
  caseId: string,
  payload: CreateInvestigationReportPayload,
) {
  return apiClient<InvestigationReport>(
    `/cases/${encodeURIComponent(caseId)}/investigation-reports`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function forwardIacCaseToDepartment(caseId: string) {
  return apiClient<ForwardToDepartmentResult>(
    `/cases/${encodeURIComponent(caseId)}/forward-to-department`,
    { method: 'POST' },
  );
}

export { getCaseEvidenceDownloadUrl };
