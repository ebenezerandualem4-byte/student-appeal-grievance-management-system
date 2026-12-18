import { apiClient } from '@/lib/apiClient';
import type {
  ReportCasesResult,
  ReportFilters,
  ReportPagination,
  ReportSummary,
  ReportCase,
} from '@/types/report';

export async function getReportSummary(): Promise<ReportSummary> {
  const response = await apiClient<ReportSummary>('/reports/summary');
  return response.data;
}

export async function listReportCases(
  filters: ReportFilters = {},
  page = 1,
  limit = 10,
): Promise<ReportCasesResult> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.status) params.set('status', filters.status);
  if (filters.departmentId) params.set('departmentId', filters.departmentId);
  if (filters.categoryId) params.set('categoryId', filters.categoryId);

  const response = await apiClient<ReportCase[]>(
    `/reports/cases?${params.toString()}`,
  );

  return {
    items: response.data,
    meta: (response as typeof response & { meta: ReportPagination }).meta,
  };
}
