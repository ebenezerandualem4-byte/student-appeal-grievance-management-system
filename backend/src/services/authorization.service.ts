import { AuthorityLevel, CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedUser } from '../types/express';

export interface CaseScopeRecord {
  id: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
}

const STAGE_ORDER: Record<CaseStage, number> = {
  [CaseStage.INITIAL_APPEAL_COMMITTEE]: 0,
  [CaseStage.DEPARTMENT]: 1,
  [CaseStage.COLLEGE]: 2,
  [CaseStage.ACADEMIC_VICE_PRESIDENT]: 3,
  [CaseStage.PRESIDENT]: 4,
  [CaseStage.COURT]: 5,
  [CaseStage.CLOSED]: 6,
};

const AUTHORITY_STAGE: Partial<Record<RoleName, CaseStage>> = {
  [RoleName.DEPARTMENT]: CaseStage.DEPARTMENT,
  [RoleName.COLLEGE]: CaseStage.COLLEGE,
  [RoleName.ACADEMIC_VICE_PRESIDENT]: CaseStage.ACADEMIC_VICE_PRESIDENT,
  [RoleName.PRESIDENT]: CaseStage.PRESIDENT,
};

export const ROLE_AUTHORITY_LEVEL: Partial<Record<RoleName, AuthorityLevel>> = {
  [RoleName.DEPARTMENT]: AuthorityLevel.DEPARTMENT,
  [RoleName.COLLEGE]: AuthorityLevel.COLLEGE,
  [RoleName.ACADEMIC_VICE_PRESIDENT]: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
  [RoleName.PRESIDENT]: AuthorityLevel.PRESIDENT,
};

export function hasReachedAuthorityStage(
  user: AuthenticatedUser,
  caseRecord: CaseScopeRecord,
): boolean {
  const stage = AUTHORITY_STAGE[user.role];
  if (!stage) {
    return false;
  }

  if (caseRecord.currentLevel === CaseStage.CLOSED) {
    return false;
  }

  return STAGE_ORDER[caseRecord.currentLevel] >= STAGE_ORDER[stage];
}

export function shouldCheckAuthorityParticipation(
  user: AuthenticatedUser,
  caseRecord: CaseScopeRecord,
): boolean {
  const stage = AUTHORITY_STAGE[user.role];
  if (!stage) {
    return false;
  }

  if (user.role === RoleName.DEPARTMENT) {
    if (!user.departmentId || user.departmentId !== caseRecord.departmentId) {
      return false;
    }
  }

  if (caseRecord.currentLevel === CaseStage.CLOSED) {
    return true;
  }

  return STAGE_ORDER[caseRecord.currentLevel] >= STAGE_ORDER[stage];
}

export interface DocumentScopeRecord {
  id: string;
  documentType: DocumentType;
  uploadedById: string;
  case: CaseScopeRecord;
}

const PRE_DEPARTMENT_STATUSES: readonly CaseStatus[] = [
  CaseStatus.SUBMITTED,
  CaseStatus.UNDER_INVESTIGATION,
];

const INTERNAL_DOCUMENT_TYPES: readonly DocumentType[] = [
  DocumentType.INVESTIGATION_REPORT,
  DocumentType.AUTHORITY_REPORT,
];

export function isStudentAllowedDocumentType(documentType: DocumentType): boolean {
  return !INTERNAL_DOCUMENT_TYPES.includes(documentType);
}

/**
 * Checks whether an authenticated user can access a case.
 */
export function canAccessCase(user: AuthenticatedUser, caseRecord: CaseScopeRecord): boolean {
  switch (user.role) {
    case RoleName.STUDENT:
      return caseRecord.studentId === user.id;

    case RoleName.INITIAL_APPEAL_COMMITTEE:
      return (
        caseRecord.currentLevel === CaseStage.INITIAL_APPEAL_COMMITTEE ||
        PRE_DEPARTMENT_STATUSES.includes(caseRecord.currentStatus)
      );

    case RoleName.DEPARTMENT:
      return (
        Boolean(user.departmentId) &&
        caseRecord.departmentId === user.departmentId &&
        !PRE_DEPARTMENT_STATUSES.includes(caseRecord.currentStatus) &&
        caseRecord.currentLevel === CaseStage.DEPARTMENT
      );

    case RoleName.COLLEGE:
      return caseRecord.currentLevel === CaseStage.COLLEGE;

    case RoleName.ACADEMIC_VICE_PRESIDENT:
      return caseRecord.currentLevel === CaseStage.ACADEMIC_VICE_PRESIDENT;

    case RoleName.PRESIDENT:
      return (
        caseRecord.currentLevel === CaseStage.PRESIDENT ||
        caseRecord.currentLevel === CaseStage.COURT
      );

    case RoleName.SYSTEM_ADMIN:
      return false;

    default:
      return false;
  }
}

/**
 * Checks whether an authenticated user can download a document.
 * Access to the parent case is required.
 */
export function canDownloadDocument(
  user: AuthenticatedUser,
  document: DocumentScopeRecord,
): boolean {
  if (!canAccessCase(user, document.case)) {
    return false;
  }

  if (user.role === RoleName.STUDENT && !isStudentAllowedDocumentType(document.documentType)) {
    return false;
  }

  return true;
}

/**
 * Grants read-only case access to internal authorities (Department, College,
 * Academic VP, President) after a case has moved past their stage or closed.
 * Excludes IAC, students, and system admins.
 */
export async function canReadCaseAsPreviousAuthority(
  user: AuthenticatedUser,
  caseRecord: CaseScopeRecord,
): Promise<boolean> {
  const authorityLevel = ROLE_AUTHORITY_LEVEL[user.role];
  if (!authorityLevel) {
    return false;
  }

  if (hasReachedAuthorityStage(user, caseRecord)) {
    if (user.role === RoleName.DEPARTMENT) {
      return Boolean(user.departmentId) && user.departmentId === caseRecord.departmentId;
    }
    return true;
  }

  if (!shouldCheckAuthorityParticipation(user, caseRecord)) {
    return false;
  }

  const [decisionCount, escalationCount, courtReferralCount] = await Promise.all([
    prisma.decision.count({
      where: { caseId: caseRecord.id, authorityLevel },
    }),
    prisma.caseEscalation.count({
      where: {
        caseId: caseRecord.id,
        OR: [{ fromLevel: authorityLevel }, { toLevel: authorityLevel }],
      },
    }),
    user.role === RoleName.PRESIDENT && prisma.courtReferral?.count
      ? prisma.courtReferral.count({ where: { caseId: caseRecord.id } })
      : Promise.resolve(0),
  ]);

  return decisionCount > 0 || escalationCount > 0 || courtReferralCount > 0;
}

/**
 * Read-only case access: active stage access OR previous-authority participation.
 */
export async function canReadCase(
  user: AuthenticatedUser,
  caseRecord: CaseScopeRecord,
): Promise<boolean> {
  if (canAccessCase(user, caseRecord)) {
    return true;
  }

  return canReadCaseAsPreviousAuthority(user, caseRecord);
}

/**
 * Read-only document download access: enforces student confidentiality on
 * internal reports and allows previous authorities read-only downloads.
 */
export async function canDownloadDocumentWithHistory(
  user: AuthenticatedUser,
  document: DocumentScopeRecord,
): Promise<boolean> {
  if (user.role === RoleName.STUDENT && !isStudentAllowedDocumentType(document.documentType)) {
    return false;
  }

  return canReadCase(user, document.case);
}

/**
 * Checks whether an authenticated user owns a notification.
 */
export function canAccessNotification(
  user: AuthenticatedUser,
  notification: { userId: string },
): boolean {
  return notification.userId === user.id;
}
