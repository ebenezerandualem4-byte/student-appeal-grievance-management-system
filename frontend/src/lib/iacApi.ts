import { apiClient } from "@/lib/apiClient";
import { USE_MOCK } from "@/lib/config";
import {
  mockForwardIacCase,
  mockGetIacCase,
  mockListIacCases,
  mockSaveIacInvestigation,
  mockSaveIacReport,
} from "@/mocks/iac";
import type {
  IacCaseDetail,
  IacCaseSummary,
  IacForwardResult,
  IacInvestigationPayload,
  IacQueueQuery,
  IacReportPayload,
} from "@/types/iac.types";

export async function listIacCases(
  query: IacQueueQuery,
): Promise<IacCaseSummary[]> {
  if (USE_MOCK) return mockListIacCases(query);
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
  });
  return apiClient<IacCaseSummary[]>(`/iac/cases?${params.toString()}`);
}

export async function getIacCase(id: string): Promise<IacCaseDetail> {
  if (USE_MOCK) return mockGetIacCase(id);
  return apiClient<IacCaseDetail>(`/iac/cases/${encodeURIComponent(id)}`);
}

export async function saveIacInvestigation(
  id: string,
  payload: IacInvestigationPayload,
): Promise<IacCaseDetail> {
  if (USE_MOCK) return mockSaveIacInvestigation(id, payload);
  return apiClient<IacCaseDetail>(`/iac/cases/${encodeURIComponent(id)}/investigation`, {
    method: "PUT",
    json: payload,
  });
}

export async function saveIacReport(
  id: string,
  payload: IacReportPayload,
): Promise<IacCaseDetail> {
  if (USE_MOCK) return mockSaveIacReport(id, payload);
  return apiClient<IacCaseDetail>(`/iac/cases/${encodeURIComponent(id)}/report`, {
    method: "PUT",
    json: payload,
  });
}

export async function forwardIacCase(
  id: string,
): Promise<IacForwardResult> {
  if (USE_MOCK) return mockForwardIacCase(id);
  return apiClient<IacForwardResult>(
    `/iac/cases/${encodeURIComponent(id)}/forward`,
    { method: "POST" },
  );
}
