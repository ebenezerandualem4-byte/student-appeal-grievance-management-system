import { apiClient } from '@/lib/apiClient';
import type {
  Department,
  LoginPayload,
  RegisterStudentPayload,
  RoleName,
  StudentProfile,
  UserSummary,
} from '@/types/auth';

export interface AuthResponseData {
  user?: UserSummary;
}

const ROLE_LABELS: Record<RoleName, string> = {
  STUDENT: 'Student',
  INITIAL_APPEAL_COMMITTEE: 'Initial Appeal Committee',
  DEPARTMENT: 'Department Head',
  COLLEGE: 'College Dean',
  ACADEMIC_VICE_PRESIDENT: 'Academic Vice President',
  PRESIDENT: 'University President',
  SYSTEM_ADMIN: 'System Administrator',
};

export function getRoleDisplayName(role: RoleName): string {
  return ROLE_LABELS[role] ?? role;
}

/**
 * Resolves the post-login landing path for a user role.
 * Note: Frontend route groups (student), (staff), (admin) resolve under /dashboard.
 */
export function getDashboardPathForRole(role: RoleName): string {
  switch (role) {
    case 'INITIAL_APPEAL_COMMITTEE':
      return '/iac';
    case 'DEPARTMENT':
      return '/department';
    case 'COLLEGE':
    case 'ACADEMIC_VICE_PRESIDENT':
    case 'PRESIDENT':
      return '/authority';
    case 'STUDENT':
    case 'SYSTEM_ADMIN':
    default:
      return '/dashboard';
  }
}

export async function loginUser(payload: LoginPayload) {
  return apiClient<UserSummary | AuthResponseData>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerStudent(payload: RegisterStudentPayload) {
  return apiClient<UserSummary | AuthResponseData>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logoutUser() {
  return apiClient<null>('/auth/logout', {
    method: 'POST',
  });
}

export async function getCurrentUser() {
  return apiClient<UserSummary>('/auth/me', {
    method: 'GET',
  });
}

export async function getStudentProfile() {
  return apiClient<StudentProfile>('/users/profile', {
    method: 'GET',
  });
}

export async function updateStudentProfile(payload: {
  fullName?: string;
  departmentId?: string;
}) {
  return apiClient<StudentProfile>('/users/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getDepartments() {
  return apiClient<Department[]>('/departments', {
    method: 'GET',
    retryOnUnauthorized: false,
  });
}
