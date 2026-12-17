import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  RoleName,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../src/types/express';

export const caseId = 'clx1234567890abcdefghij';
export const departmentId = 'dept-1';
export const studentId = 'student-user';
export const caseNumber = 'DBU-COC-2026-0001';
export const caseTitle = 'Grade appeal';

export const departmentActor: AuthenticatedUser = {
  id: 'department-user',
  role: RoleName.DEPARTMENT,
  departmentId,
};

export const otherDepartmentActor: AuthenticatedUser = {
  ...departmentActor,
  id: 'other-department-user',
  departmentId: 'dept-2',
};

export const collegeActor: AuthenticatedUser = {
  id: 'college-user',
  role: RoleName.COLLEGE,
  departmentId: null,
};

export const avpActor: AuthenticatedUser = {
  id: 'avp-user',
  role: RoleName.ACADEMIC_VICE_PRESIDENT,
  departmentId: null,
};

export const presidentActor: AuthenticatedUser = {
  id: 'president-user',
  role: RoleName.PRESIDENT,
  departmentId: null,
};

export const studentActor: AuthenticatedUser = {
  id: studentId,
  role: RoleName.STUDENT,
  departmentId: null,
};

export const iacActor: AuthenticatedUser = {
  id: 'iac-user',
  role: RoleName.INITIAL_APPEAL_COMMITTEE,
  departmentId: null,
};

export const adminActor: AuthenticatedUser = {
  id: 'admin-user',
  role: RoleName.SYSTEM_ADMIN,
  departmentId: null,
};

export const nonAuthorityActors = [studentActor, iacActor, adminActor];

export const decisionRecord = {
  id: 'decision-1',
  caseId,
  authorityId: departmentActor.id,
  authorityLevel: AuthorityLevel.DEPARTMENT,
  outcome: DecisionOutcome.RESOLVED,
  description: 'The appeal was reviewed and resolved.',
  recommendation: null,
  decisionDate: new Date('2026-12-16T10:00:00.000Z'),
};

export interface AuthorityFixture {
  label: string;
  actor: AuthenticatedUser;
  level: AuthorityLevel;
  stage: CaseStage;
  entryStatus: CaseStatus;
  reviewStatus: CaseStatus;
  next?: {
    level: AuthorityLevel;
    stage: CaseStage;
    status: CaseStatus;
    label: string;
  };
}

export const upperAuthorities: AuthorityFixture[] = [
  {
    label: 'College',
    actor: collegeActor,
    level: AuthorityLevel.COLLEGE,
    stage: CaseStage.COLLEGE,
    entryStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    reviewStatus: CaseStatus.COLLEGE_REVIEW,
    next: {
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      label: 'Academic Vice President',
    },
  },
  {
    label: 'Academic Vice President',
    actor: avpActor,
    level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
    stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
    entryStatus: CaseStatus.ESCALATED_TO_AVP,
    reviewStatus: CaseStatus.AVP_REVIEW,
    next: {
      level: AuthorityLevel.PRESIDENT,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      label: 'President',
    },
  },
  {
    label: 'President',
    actor: presidentActor,
    level: AuthorityLevel.PRESIDENT,
    stage: CaseStage.PRESIDENT,
    entryStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
    reviewStatus: CaseStatus.PRESIDENT_REVIEW,
  },
];

export const escalatingAuthorities: Array<
  AuthorityFixture & { next: NonNullable<AuthorityFixture['next']> }
> = upperAuthorities.filter(
  (fixture): fixture is AuthorityFixture & { next: NonNullable<AuthorityFixture['next']> } =>
    fixture.next !== undefined,
);

export const hierarchyStages: Array<{ stage: CaseStage; status: CaseStatus }> = [
  { stage: CaseStage.DEPARTMENT, status: CaseStatus.DEPARTMENT_REVIEW },
  { stage: CaseStage.COLLEGE, status: CaseStatus.COLLEGE_REVIEW },
  { stage: CaseStage.ACADEMIC_VICE_PRESIDENT, status: CaseStatus.AVP_REVIEW },
  { stage: CaseStage.PRESIDENT, status: CaseStatus.PRESIDENT_REVIEW },
];

export function baseCase(overrides: Record<string, unknown> = {}) {
  return {
    id: caseId,
    caseNumber,
    title: caseTitle,
    studentId,
    departmentId,
    currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    currentLevel: CaseStage.DEPARTMENT,
    decisions: [] as Array<{ id: string; outcome: DecisionOutcome }>,
    ...overrides,
  };
}
