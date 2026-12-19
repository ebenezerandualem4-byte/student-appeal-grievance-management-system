'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { useAuth } from '@/hooks/useAuth';

const AUTH_PATHS = ['/login', '/register'];

/** Shared application frame for public and authenticated pages. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const isAuthPage = AUTH_PATHS.some((route) => pathname.startsWith(route));
  const showSidebar = Boolean(isAuthenticated && user && !isAuthPage);
  const sidebarOffset = showSidebar ? (isSidebarCollapsed ? 'lg:ml-20' : 'lg:ml-64') : '';

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-[#f1f5f9]">
        <main className="min-h-screen">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <a href="#main-content" className="sr-only z-[100] rounded-lg bg-surface px-4 py-3 text-slate-900 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus-visible:outline-2 focus-visible:outline-brand-600">
        Skip to main content
      </a>
      <Navbar
        showMenuButton={showSidebar}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
      />
      <div className="flex flex-1">
        {showSidebar && user && (
          <Sidebar
            role={user.role}
            user={user}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapsed={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
            isMobileOpen={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
          />
        )}
        <main id="main-content" tabIndex={-1} className={`min-w-0 flex-1 transition-[margin-left] duration-200 print:ml-0 ${sidebarOffset} ${isAuthPage ? 'overflow-hidden' : ''}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
