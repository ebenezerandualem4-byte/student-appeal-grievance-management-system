import { CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { AuthenticatedUser } from '../types/express';

export interface CaseScopeRecord {
  id: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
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

/**
 * Checks whether an authenticated user can access a case.
 */
export function canAccessCase(
  user: AuthenticatedUser,
  caseRecord: CaseScopeRecord,
): boolean {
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
        !PRE_DEPARTMENT_STATUSES.includes(caseRecord.currentStatus)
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

  if (
    user.role === RoleName.STUDENT &&
    document.documentType === DocumentType.INVESTIGATION_REPORT
  ) {
    return false;
  }

  return true;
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
