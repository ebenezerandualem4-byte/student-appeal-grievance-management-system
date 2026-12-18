import type {
  CaseDetail,
  CaseListItem,
  CaseListMeta,
} from '@/types/case';

export type UpperAuthorityRole =
  | 'COLLEGE'
  | 'ACADEMIC_VICE_PRESIDENT'
  | 'PRESIDENT';

export type UpperAuthorityDecisionOutcome =
  | 'RESOLVED'
  | 'UNRESOLVED_ESCALATE';

export interface AuthorityQueueResult {
  items: CaseListItem[];
  meta: CaseListMeta;
}

export interface AuthorityInvestigationReport {
  id: string;
  caseId: string;
  preparedById: string;
  summary: string;
  findings: string;
  reportDate: string;
}

export interface AuthorityDecisionPayload {
  outcome: UpperAuthorityDecisionOutcome;
  description: string;
  recommendation?: string;
}

export interface AuthorityDecision {
  id: string;
  caseId: string;
  authorityId: string;
  authorityLevel: UpperAuthorityRole;
  outcome: UpperAuthorityDecisionOutcome | 'REFER_TO_COURT';
  description: string;
  recommendation: string | null;
  decisionDate: string;
}

export interface AuthorityEscalationPayload {
  reason: string;
}

export interface AuthorityEscalationResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: string;
    currentLevel: string;
  };
  escalation: {
    id: string;
    fromLevel: UpperAuthorityRole;
    toLevel: UpperAuthorityRole;
    reason: string;
    escalationDate: string;
  };
}

export interface AuthorityCloseResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: 'RESOLVED_CLOSED';
    currentLevel: 'CLOSED';
    closedAt: string;
  };
  decisionId: string | null;
}

export interface AuthorityCaseReviewData {
  caseDetail: CaseDetail;
  reports: AuthorityInvestigationReport[];
}
