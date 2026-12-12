import { AuthorityLevel, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { AuthenticatedUser } from '../types/express';

export interface CaseScopeRecord {
  id: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: AuthorityLevel;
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
 * Evaluates whether an authenticated user is authorized to read/access a specific Case.
 * Enforces NFR-03 (Authorization), NFR-04 (Confidentiality), and BR-02 / BR-09.
 */
export function canAccessCase(user: AuthenticatedUser, caseRecord: CaseScopeRecord): boolean {
  switch (user.role) {
    case RoleName.STUDENT:
      return caseRecord.studentId === user.id;

    case RoleName.INITIAL_APPEAL_COMMITTEE:
      return (
        caseRecord.currentLevel === AuthorityLevel.INITIAL_APPEAL_COMMITTEE ||
        PRE_DEPARTMENT_STATUSES.includes(caseRecord.currentStatus)
      );

    case RoleName.DEPARTMENT:
      // Department users can only access cases in their own department that have been forwarded to/past Department
      return (
        Boolean(user.departmentId) &&
        caseRecord.departmentId === user.departmentId &&
        !PRE_DEPARTMENT_STATUSES.includes(caseRecord.currentStatus)
      );

    case RoleName.COLLEGE:
      return caseRecord.currentLevel === AuthorityLevel.COLLEGE;

    case RoleName.ACADEMIC_VICE_PRESIDENT:
      return caseRecord.currentLevel === AuthorityLevel.ACADEMIC_VICE_PRESIDENT;

    case RoleName.PRESIDENT:
      return (
        caseRecord.currentLevel === AuthorityLevel.PRESIDENT ||
        caseRecord.currentLevel === AuthorityLevel.COURT
      );

    case RoleName.SYSTEM_ADMIN:
      // System Admin manages accounts/config/reports; confidential case contents remain restricted
      return false;

    default:
      return false;
  }
}

/**
 * Evaluates whether an authenticated user can generate a signed download URL for a Document.
 * Enforces SDD Section 5.7 (same authorization as parent Case, plus student confidentiality).
 */
export function canDownloadDocument(
  user: AuthenticatedUser,
  document: DocumentScopeRecord,
): boolean {
  if (!canAccessCase(user, document.case)) {
    return false;
  }

  // Students can download their own uploaded evidence; internal investigation reports
  // are only accessible to staff/authorities unless explicitly shared via decisions.
  if (user.role === RoleName.STUDENT && document.documentType === DocumentType.INVESTIGATION_REPORT) {
    return false;
  }

  return true;
}

/**
 * Evaluates whether an authenticated user owns a notification.
 */
export function canAccessNotification(
  user: AuthenticatedUser,
  notification: { userId: string },
): boolean {
  return notification.userId === user.id;
}
