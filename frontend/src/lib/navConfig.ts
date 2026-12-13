import { FilePlus2, LayoutDashboard, UserRound, type LucideIcon } from "lucide-react";
import type { Role } from "@/types/auth.types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
}

const startsWith = (href: string) => (pathname: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const STUDENT_NAV: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    // The case detail page belongs to the dashboard section, the submit form does not.
    isActive: (p) => p === "/dashboard" || (p.startsWith("/cases/") && p !== "/cases/new"),
  },
  { label: "Submit case", href: "/cases/new", icon: FilePlus2, isActive: startsWith("/cases/new") },
  { label: "Profile", href: "/profile", icon: UserRound, isActive: startsWith("/profile") },
];

const STAFF_NAV: NavItem[] = [
  { label: "Dashboard", href: "/staff/dashboard", icon: LayoutDashboard, isActive: startsWith("/staff") },
];

const IAC_NAV: NavItem[] = [
  { label: "IAC queue", href: "/staff/iac", icon: LayoutDashboard, isActive: startsWith("/staff/iac") },
];

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, isActive: startsWith("/admin") },
];

// Add links here as each area is built (admin: users, departments, reports; staff: inbox...).
export function navFor(role: Role): NavItem[] {
  if (role === "STUDENT") return STUDENT_NAV;
  if (role === "SYSTEM_ADMIN") return ADMIN_NAV;
  if (role === "INITIAL_APPEAL_COMMITTEE") return IAC_NAV;
  return STAFF_NAV;
}