import type {
  CaseDetail,
  CaseDocument,
  CaseListItem,
  CaseListMeta,
  SignedDocumentDownload,
} from '@/types/case';

export type DepartmentDecisionOutcome =
  | 'RESOLVED'
  | 'UNRESOLVED_ESCALATE';

export type DepartmentCaseListItem = CaseListItem;

export interface DepartmentQueueResult {
  items: DepartmentCaseListItem[];
  meta: CaseListMeta;
}

export interface DepartmentInvestigationReport {
  id: string;
  caseId: string;
  preparedById: string;
  summary: string;
  findings: string;
  reportDate: string;
}

export interface DepartmentCaseReviewData {
  caseDetail: CaseDetail;
  reports: DepartmentInvestigationReport[];
  documents: CaseDocument[];
}

export interface CreateDepartmentDecisionPayload {
  outcome: DepartmentDecisionOutcome;
  description: string;
  recommendation?: string;
}

export interface DepartmentDecision {
  id: string;
  caseId: string;
  authorityId: string;
  authorityLevel: 'DEPARTMENT';
  outcome: DepartmentDecisionOutcome | 'REFER_TO_COURT';
  description: string;
  recommendation: string | null;
  decisionDate: string;
}

export interface EscalateDepartmentCasePayload {
  reason: string;
}

export interface DepartmentCloseResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: 'RESOLVED_CLOSED';
    currentLevel: 'CLOSED';
    closedAt: string;
  };
  decisionId: string;
}

export interface DepartmentEscalationResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: 'ESCALATED_TO_COLLEGE';
    currentLevel: 'COLLEGE';
  };
  escalation: {
    id: string;
    fromLevel: 'DEPARTMENT';
    toLevel: 'COLLEGE';
    reason: string;
    escalationDate: string;
  };
}

export type { CaseDocument, SignedDocumentDownload };
