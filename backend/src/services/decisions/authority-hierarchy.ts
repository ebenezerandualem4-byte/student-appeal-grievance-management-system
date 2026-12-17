import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  RoleName,
} from '@prisma/client';

export interface NextAuthorityConfig {
  level: AuthorityLevel;
  stage: CaseStage;
  status: CaseStatus;
  label: string;
}

export interface AuthorityConfig {
  role: RoleName;
  level: AuthorityLevel;
  stage: CaseStage;
  label: string;
  entryStatus: CaseStatus;
  reviewStatus: CaseStatus;
  allowedOutcomes: readonly DecisionOutcome[];
  next?: NextAuthorityConfig;
}

export interface AuthorityCaseRecord {
  id: string;
  caseNumber: string;
  title: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
  decisions: Array<{ id: string; outcome: DecisionOutcome }>;
}

/**
 * Internal university appeal hierarchy (SRS BR-07, SDD 4.5):
 * Department -> College -> Academic Vice President -> President.
 * Each authority may only act while the case is at its own stage, and only
 * one decision per authority level is allowed. The President records the
 * final university-level decision; no internal escalation exists beyond it.
 */
const AUTHORITY_WORKFLOW: readonly AuthorityConfig[] = [
  {
    role: RoleName.DEPARTMENT,
    level: AuthorityLevel.DEPARTMENT,
    stage: CaseStage.DEPARTMENT,
    label: 'Department',
    entryStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    reviewStatus: CaseStatus.DEPARTMENT_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.COLLEGE,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.ESCALATED_TO_COLLEGE,
      label: 'College',
    },
  },
  {
    role: RoleName.COLLEGE,
    level: AuthorityLevel.COLLEGE,
    stage: CaseStage.COLLEGE,
    label: 'College',
    entryStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    reviewStatus: CaseStatus.COLLEGE_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      label: 'Academic Vice President',
    },
  },
  {
    role: RoleName.ACADEMIC_VICE_PRESIDENT,
    level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
    stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
    label: 'Academic Vice President',
    entryStatus: CaseStatus.ESCALATED_TO_AVP,
    reviewStatus: CaseStatus.AVP_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.PRESIDENT,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      label: 'President',
    },
  },
  {
    role: RoleName.PRESIDENT,
    level: AuthorityLevel.PRESIDENT,
    stage: CaseStage.PRESIDENT,
    label: 'President',
    entryStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
    reviewStatus: CaseStatus.PRESIDENT_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED],
  },
];

export function findAuthorityConfig(role: RoleName): AuthorityConfig | undefined {
  return AUTHORITY_WORKFLOW.find((config) => config.role === role);
}
