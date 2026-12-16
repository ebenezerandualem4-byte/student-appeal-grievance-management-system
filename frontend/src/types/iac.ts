import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
} from '@/types/case';

export type IacCaseStatus = 'SUBMITTED' | 'UNDER_INVESTIGATION';

export interface IacQueueResult {
  items: CaseListItem[];
  meta: CaseListMeta;
}

export interface InvestigationReport {
  id: string;
  caseId: string;
  preparedById: string;
  summary: string;
  findings: string;
  reportDate: string;
}

export interface IacCaseReviewData {
  caseDetail: CaseDetail;
  reports: InvestigationReport[];
}

export interface CreateInvestigationReportPayload {
  summary: string;
  findings: string;
}

export interface ForwardToDepartmentResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: string;
    currentLevel: string;
  };
  departmentName: string;
  reportCount: number;
}
