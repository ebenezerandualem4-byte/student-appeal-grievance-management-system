import type { Role } from "@/types/auth.types";

export const ROLE_LABEL: Record<Role, string> = {
  STUDENT: "Student",
  INITIAL_APPEAL_COMMITTEE: "Initial Appeal Committee",
  DEPARTMENT: "Department",
  COLLEGE: "College",
  ACADEMIC_VICE_PRESIDENT: "Academic Vice President",
  PRESIDENT: "President",
  SYSTEM_ADMIN: "System Administrator",
};

/** The five authority roles share the /staff area. */
export const STAFF_ROLES: Role[] = [
  "INITIAL_APPEAL_COMMITTEE",
  "DEPARTMENT",
  "COLLEGE",
  "ACADEMIC_VICE_PRESIDENT",
  "PRESIDENT",
];

/** Where each role lands after login (and when it opens a page it may not use). */
export function roleHome(role: Role): string {
  if (role === "STUDENT") return "/dashboard";
  if (role === "SYSTEM_ADMIN") return "/admin/dashboard";
  if (role === "INITIAL_APPEAL_COMMITTEE") return "/staff/iac";
  return "/staff/dashboard";
}

const pathOnly = (path: string) => path.split(/[?#]/)[0];
const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** UX helper only. The backend decides what a role may actually do. */
export function canRoleOpen(role: Role, path: string): boolean {
  const p = pathOnly(path);
  if (role === "SYSTEM_ADMIN") return under(p, "/admin");
  if (role === "STUDENT") return !under(p, "/staff") && !under(p, "/admin");
  return under(p, "/staff");
}

/**
 * Accepts a "?next=" value only if it is a plain path inside this site.
 * Rejects "//evil.com", "/\evil.com", "https://evil.com" and the auth pages themselves.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (/[\u0000-\u001f]/.test(next)) return null;
  const p = pathOnly(next);
  if (p === "/" || under(p, "/login") || under(p, "/register")) return null;
  return next;
}

/** Role-aware destination after a successful login. */
export function postLoginPath(role: Role, next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe && canRoleOpen(role, safe) ? safe : roleHome(role);
}