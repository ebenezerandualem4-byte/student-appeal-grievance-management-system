'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Building2,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  UserCircle,
  Users,
} from 'lucide-react';
import type { RoleName } from '@/types/auth';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavItemsForRole(role: RoleName): NavItem[] {
  if (role === 'STUDENT') {
    return [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'Submit Appeal', href: '/cases/new', icon: FilePlus2 },
      { label: 'My Profile', href: '/profile', icon: UserCircle },
    ];
  }

  if (role === 'SYSTEM_ADMIN') {
    return [
      { label: 'Admin Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'User Management', href: '/users', icon: Users },
      { label: 'Departments', href: '/departments', icon: Building2 },
      { label: 'Reports', href: '/reports', icon: BarChart3 },
    ];
  }

  return [
    { label: 'Review Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Case Queue', href: '/dashboard#cases', icon: FolderKanban },
    { label: 'My Profile', href: '/profile', icon: UserCircle },
  ];
}

export interface SidebarProps {
  role: RoleName;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

/**
 * Role-aware responsive sidebar navigation (desktop fixed column + mobile drawer).
 */
export function Sidebar({ role, isMobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const items = getNavItemsForRole(role);

  const navContent = (
    <nav aria-label="Sidebar navigation" className="flex flex-col gap-1 p-4">
      <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Workspace
      </p>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href ||
          (item.href !== '/dashboard' && pathname.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onCloseMobile}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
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
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-surface lg:block">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 flex w-72 max-w-[86vw] flex-col border-r border-slate-200 bg-surface shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
