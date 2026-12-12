// Role names are the backend's RoleName enum (backend/prisma/schema.prisma).
export type Role =
  | "STUDENT"
  | "INITIAL_APPEAL_COMMITTEE"
  | "DEPARTMENT"
  | "COLLEGE"
  | "ACADEMIC_VICE_PRESIDENT"
  | "PRESIDENT"
  | "SYSTEM_ADMIN";

/** The logged-in user as returned by POST /auth/login and GET /auth/me. */
export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  departmentId?: string | null;
  studentIdNumber?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

/** Body of POST /auth/register (SDD 6.3.2). The role is never sent: the server sets STUDENT. */
export interface RegisterInput {
  studentIdNumber: string;
  fullName: string;
  email: string;
  departmentId: string;
  password: string;
  confirmPassword: string;
}

export interface DepartmentOption {
  id: string;
  name: string;
}

export type LoginField = "email" | "password";
export type RegisterField =
  | "studentIdNumber"
  | "fullName"
  | "email"
  | "departmentId"
  | "password"
  | "confirmPassword";