import { apiClient } from "@/lib/apiClient";
import { USE_MOCK } from "@/lib/config";
import {
  mockDepartments,
  mockLogin,
  mockLogout,
  mockMe,
  mockRegister,
} from "@/mocks/auth";
import type {
  DepartmentOption,
  LoginInput,
  RegisterInput,
  Role,
  SessionUser,
} from "@/types/auth.types";

// Auth endpoints (PROJECT_BLUEPRINT 5.2):
//   POST /auth/register   POST /auth/login   POST /auth/logout   GET /auth/me
// The session lives in an HTTP-only cookie set by the server. JavaScript never sees the token.
//
// ASSUMPTION (confirm with the backend team): success bodies are
//   { success: true, data: { user: { id, fullName, email, role, ... } } }
// and GET /departments is readable WITHOUT login (the registration form needs it).

/** Accepts { role: "STUDENT" } or { role: { name: "STUDENT" } } so either backend shape works. */
function toSessionUser(raw: unknown): SessionUser {
  const value = (raw ?? {}) as Record<string, unknown>;
  const roleValue = value.role as string | { name?: string } | undefined;
  const role = (typeof roleValue === "string" ? roleValue : roleValue?.name) as Role | undefined;
  if (!value.id || !role) throw new Error("The server returned an unexpected user profile.");
  return {
    id: String(value.id),
    fullName: String(value.fullName ?? ""),
    email: String(value.email ?? ""),
    role,
    departmentId: (value.departmentId as string | null | undefined) ?? null,
    studentIdNumber: (value.studentIdNumber as string | null | undefined) ?? null,
  };
}

const unwrapUser = (data: unknown) =>
  toSessionUser((data as { user?: unknown } | null)?.user ?? data);

export async function getMe(): Promise<SessionUser> {
  if (USE_MOCK) return mockMe();
  return unwrapUser(await apiClient("/auth/me", { skipUnauthorizedHandler: true }));
}

export async function login(input: LoginInput): Promise<SessionUser> {
  if (USE_MOCK) return mockLogin(input);
  const data = await apiClient<{ user?: unknown } | null>("/auth/login", {
    method: "POST",
    json: { email: input.email, password: input.password },
    skipUnauthorizedHandler: true, // a 401 here means "wrong password", not "session expired"
  });
  // Some backends only set the cookie. Fall back to asking who we are.
  return data?.user ? toSessionUser(data.user) : getMe();
}

export async function register(input: RegisterInput): Promise<void> {
  if (USE_MOCK) return mockRegister(input);
  await apiClient("/auth/register", {
    method: "POST",
    json: {
      studentIdNumber: input.studentIdNumber,
      fullName: input.fullName,
      email: input.email,
      departmentId: input.departmentId,
      password: input.password,
      confirmPassword: input.confirmPassword,
    },
    skipUnauthorizedHandler: true,
  });
}

export async function logout(): Promise<void> {
  if (USE_MOCK) return mockLogout();
  await apiClient("/auth/logout", { method: "POST", skipUnauthorizedHandler: true });
}

export async function listDepartments(): Promise<DepartmentOption[]> {
  if (USE_MOCK) return mockDepartments();
  const data = await apiClient<unknown>("/departments", { skipUnauthorizedHandler: true });
  const list = Array.isArray(data) ? data : (data as { departments?: unknown[] } | null)?.departments ?? [];
  return list.map((d) => {
    const item = d as { id: string | number; name: string };
    return { id: String(item.id), name: item.name };
  });
}