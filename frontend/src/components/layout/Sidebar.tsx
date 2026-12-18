
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Building2,
  ChevronDown,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Tags,
  UserCircle,
  Users,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import type { RoleName, UserSummary } from '@/types/auth';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavItemsForRole(role: RoleName): NavItem[] {
  if (role === 'STUDENT') {
    return [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'My Cases', href: '/cases', icon: FolderKanban },
      { label: 'Submit Appeal', href: '/cases/new', icon: FilePlus2 },
    ];
  }

  if (role === 'SYSTEM_ADMIN') {
    return [
      { label: 'Admin Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'User Management', href: '/users', icon: Users },
      { label: 'Departments', href: '/departments', icon: Building2 },
      { label: 'Grievance Categories', href: '/categories', icon: Tags },
      { label: 'Reports', href: '/reports', icon: BarChart3 },
    ];
  }

  if (role === 'INITIAL_APPEAL_COMMITTEE') {
    return [
      { label: 'Dashboard', href: '/iac', icon: LayoutDashboard },
      { label: 'Case Queue', href: '/iac/cases', icon: FolderKanban },
    ];
  }

  if (role === 'DEPARTMENT') {
    return [
      { label: 'Dashboard', href: '/department', icon: LayoutDashboard },
      { label: 'Case Queue', href: '/department/cases', icon: FolderKanban },
      { label: 'Reports', href: '/reports', icon: BarChart3 },
    ];
  }

  if (
    role === 'COLLEGE' ||
    role === 'ACADEMIC_VICE_PRESIDENT' ||
    role === 'PRESIDENT'
  ) {
    return [
      { label: 'Dashboard', href: '/authority', icon: LayoutDashboard },
      { label: 'Case Queue', href: '/authority/cases', icon: FolderKanban },
      { label: 'Reports', href: '/reports', icon: BarChart3 },
    ];
  }

  return [
    { label: 'Review Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Case Queue', href: '/dashboard#cases', icon: FolderKanban },
  ];
}

function SidebarPanelIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M9 3.5v17" />
    </svg>
  );
}

export interface SidebarProps {
  role: RoleName;
  user: UserSummary;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

interface SidebarContentProps {
  items: NavItem[];
  pathname: string;
  user: UserSummary;
  collapsed: boolean;
  showCollapseButton: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
  onLogout: () => Promise<void>;
}

function SidebarContent({
  items,
  pathname,
  user,
  collapsed,
  showCollapseButton,
  onToggleCollapsed,
  onCloseMobile,
  onLogout,
}: SidebarContentProps) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      await onLogout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {showCollapseButton && (
        <div
          className={`hidden p-3 lg:flex ${
            collapsed ? 'justify-center' : 'justify-end'
          }`}
        >
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <SidebarPanelIcon />
          </button>
        </div>
      )}

      <nav
        aria-label="Sidebar navigation"
        className={`flex flex-1 flex-col gap-1 ${
          collapsed ? 'px-2 py-2' : 'p-4'
        }`}
      >
        <p
          className={`mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 ${
            collapsed ? 'sr-only' : ''
          }`}
        >
          Workspace
        </p>

        {items.map((item) => {
          const Icon = item.icon;
          const itemPath = item.href.split('#')[0];

          const isActive =
            pathname === itemPath ||
            (!item.href.includes('#') &&
              !['/dashboard', '/iac', '/department', '/authority'].includes(
                itemPath
              ) &&
              pathname.startsWith(`${itemPath}/`));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={`flex min-h-11 items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                collapsed ? 'justify-center px-2' : 'gap-3 px-3'
              } ${
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-brand-600' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />

              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div
        className={`relative mt-auto border-t border-slate-200 ${
          collapsed ? 'p-2' : 'p-3'
        }`}
      >
        {isProfileMenuOpen && (
          <div
            className={`z-50 rounded-xl border border-slate-200 bg-surface p-2 shadow-xl ${
              collapsed
                ? 'absolute bottom-2 left-full ml-2 w-56'
                : 'mb-2 w-full'
            }`}
            aria-label="Profile actions"
          >
            <Link
              href="/profile"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onCloseMobile();
              }}
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <UserCircle className="h-4 w-4" aria-hidden="true" />
              {user.role === 'STUDENT' ? 'Edit profile' : 'My profile'}
            </Link>

            <div className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium text-slate-700">
              <span>Dark mode</span>
              <ThemeToggle />
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {isLoggingOut ? 'Signing out...' : 'Logout'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsProfileMenuOpen((open) => !open)}
          aria-label={collapsed ? `${user.fullName} profile menu` : undefined}
          aria-expanded={isProfileMenuOpen}
          aria-haspopup="menu"
          title={collapsed ? user.fullName : undefined}
          className={`flex min-h-12 w-full items-center rounded-xl text-left transition-colors hover:bg-slate-100 ${
            collapsed ? 'justify-center px-2' : 'gap-3 px-2'
          }`}
        >
          <UserCircle
            className="h-5 w-5 shrink-0 text-brand-600"
            aria-hidden="true"
          />

          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {user.fullName}
                </span>

                <span className="block truncate text-xs text-slate-500">
                  Profile &amp; settings
                </span>
              </span>

              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                  isProfileMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * Role-aware sidebar with a collapsible desktop layout and mobile drawer.
 */
export function Sidebar({
  role,
  user,
  isCollapsed,
  onToggleCollapsed,
  isMobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const items = getNavItemsForRole(role);
  const { logout } = useAuth();

  const contentProps = {
    items,
    pathname,
    user,
    onCloseMobile,
    onLogout: logout,
  };

  return (
    <>
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-surface transition-[width] duration-200 lg:block ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <SidebarContent
          {...contentProps}
          collapsed={isCollapsed}
          showCollapseButton
          onToggleCollapsed={onToggleCollapsed}
        />
      </aside>

      {isMobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            aria-hidden="true"
            onClick={onCloseMobile}
          />

          <aside className="relative z-50 flex w-72 max-w-[86vw] flex-col border-r border-slate-200 bg-surface shadow-xl">
            <SidebarContent
              {...contentProps}
              collapsed={false}
              showCollapseButton={false}
              onToggleCollapsed={onToggleCollapsed}
            />
          </aside>
        </div>
      )}
    </>
  );
}
