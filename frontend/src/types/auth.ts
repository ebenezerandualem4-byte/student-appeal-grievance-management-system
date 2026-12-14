export type RoleName =
  | 'STUDENT'
  | 'INITIAL_APPEAL_COMMITTEE'
  | 'DEPARTMENT'
  | 'COLLEGE'
  | 'ACADEMIC_VICE_PRESIDENT'
  | 'PRESIDENT'
  | 'SYSTEM_ADMIN';

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface UserSummary {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  role: RoleName;
  departmentId: string | null;
  accountStatus: AccountStatus;
}

export interface Department {
  id: string;
  name: string;
  description?: string | null;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details: ApiErrorDetail[];
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterStudentPayload {
  studentIdNumber: string;
  fullName: string;
  email: string;
  departmentId: string;
  password: string;
}

export interface StudentProfile extends UserSummary {
  department: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
}
