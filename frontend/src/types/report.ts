export type CaseStatus =
  | 'SUBMITTED'
  | 'UNDER_INVESTIGATION'
  | 'FORWARDED_TO_DEPARTMENT'
  | 'DEPARTMENT_REVIEW'
  | 'ESCALATED_TO_COLLEGE'
  | 'COLLEGE_REVIEW'
  | 'ESCALATED_TO_AVP'
  | 'AVP_REVIEW'
  | 'ESCALATED_TO_PRESIDENT'
  | 'PRESIDENT_REVIEW'
  | 'REFERRED_TO_COURT'
  | 'COURT_OUTCOME_RECORDED'
  | 'RESOLVED_CLOSED';

export interface ReportSummary {
  submittedCases: number;
  pendingCases: number;
  resolvedCases: number;
  escalatedCases: number;
  totalCases: number;
}

export interface ReportCase {
  id: string;
  caseNumber: string;
  currentStatus: CaseStatus;
  currentLevel: string;
  submissionDate: string;
  closedAt: string | null;
  department: { name: string };
  category: { name: string };
}

export interface ReportPagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface ReportCasesResult {
  items: ReportCase[];
  meta: ReportPagination;
}

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  status?: CaseStatus | '';
  departmentId?: string;
  categoryId?: string;
}
