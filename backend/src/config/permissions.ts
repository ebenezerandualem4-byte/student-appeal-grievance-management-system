import { RoleName } from '@prisma/client';

export const Permissions = {
  PROFILE_READ_OWN: 'PROFILE_READ_OWN',
  PROFILE_UPDATE_OWN: 'PROFILE_UPDATE_OWN',

  CASE_CREATE: 'CASE_CREATE',
  CASE_READ_OWN: 'CASE_READ_OWN',
  CASE_READ_ASSIGNED: 'CASE_READ_ASSIGNED',

  DOCUMENT_UPLOAD_OWN: 'DOCUMENT_UPLOAD_OWN',
  DOCUMENT_UPLOAD_INVESTIGATION: 'DOCUMENT_UPLOAD_INVESTIGATION',
  DOCUMENT_DOWNLOAD: 'DOCUMENT_DOWNLOAD',

  INVESTIGATION_CREATE: 'INVESTIGATION_CREATE',
  INVESTIGATION_FORWARD: 'INVESTIGATION_FORWARD',

  DECISION_RECORD: 'DECISION_RECORD',
  CASE_ESCALATE: 'CASE_ESCALATE',
  CASE_CLOSE: 'CASE_CLOSE',

  COURT_REFERRAL_RECORD: 'COURT_REFERRAL_RECORD',
  COURT_OUTCOME_RECORD: 'COURT_OUTCOME_RECORD',

  NOTIFICATION_READ_OWN: 'NOTIFICATION_READ_OWN',
  NOTIFICATION_UPDATE_OWN: 'NOTIFICATION_UPDATE_OWN',

  ADMIN_USER_MANAGE: 'ADMIN_USER_MANAGE',
  ADMIN_ROLE_ASSIGN: 'ADMIN_ROLE_ASSIGN',
  ADMIN_DEPARTMENT_MANAGE: 'ADMIN_DEPARTMENT_MANAGE',

  REPORT_VIEW: 'REPORT_VIEW',
  REPORT_EXPORT: 'REPORT_EXPORT',
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions];

/**
 * Role-Permission Matrix aligned with SRS Section 2.2 / 7 and SDD Section 7.3.
 * Note: External Court is an outside entity with NO login role; referrals and
 * outcomes are recorded by the President (and outcome updates by President/Admin).
 */
export const ROLE_PERMISSIONS: Record<RoleName, readonly Permission[]> = {
  [RoleName.STUDENT]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_CREATE,
    Permissions.CASE_READ_OWN,
    Permissions.DOCUMENT_UPLOAD_OWN,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
  ],
  [RoleName.INITIAL_APPEAL_COMMITTEE]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_READ_ASSIGNED,
    Permissions.DOCUMENT_UPLOAD_INVESTIGATION,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.INVESTIGATION_CREATE,
    Permissions.INVESTIGATION_FORWARD,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
  ],
  [RoleName.DEPARTMENT]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_READ_ASSIGNED,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.DECISION_RECORD,
    Permissions.CASE_ESCALATE,
    Permissions.CASE_CLOSE,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
    Permissions.REPORT_VIEW,
  ],
  [RoleName.COLLEGE]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_READ_ASSIGNED,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.DECISION_RECORD,
    Permissions.CASE_ESCALATE,
    Permissions.CASE_CLOSE,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
    Permissions.REPORT_VIEW,
  ],
  [RoleName.ACADEMIC_VICE_PRESIDENT]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_READ_ASSIGNED,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.DECISION_RECORD,
    Permissions.CASE_ESCALATE,
    Permissions.CASE_CLOSE,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
    Permissions.REPORT_VIEW,
  ],
  [RoleName.PRESIDENT]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.CASE_READ_ASSIGNED,
    Permissions.DOCUMENT_DOWNLOAD,
    Permissions.DECISION_RECORD,
    Permissions.CASE_CLOSE,
    Permissions.COURT_REFERRAL_RECORD,
    Permissions.COURT_OUTCOME_RECORD,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
    Permissions.REPORT_VIEW,
  ],
  [RoleName.SYSTEM_ADMIN]: [
    Permissions.PROFILE_READ_OWN,
    Permissions.PROFILE_UPDATE_OWN,
    Permissions.COURT_OUTCOME_RECORD,
    Permissions.NOTIFICATION_READ_OWN,
    Permissions.NOTIFICATION_UPDATE_OWN,
    Permissions.ADMIN_USER_MANAGE,
    Permissions.ADMIN_ROLE_ASSIGN,
    Permissions.ADMIN_DEPARTMENT_MANAGE,
    Permissions.REPORT_VIEW,
    Permissions.REPORT_EXPORT,
  ],
};

export function hasPermission(role: RoleName, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
