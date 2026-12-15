'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopInfoBar } from '@/components/layout/TopInfoBar';
import { DbuLogo } from '@/components/ui/DbuLogo';
import { useAuth } from '@/hooks/useAuth';

const AUTH_PATHS = ['/login', '/register'];

function Footer() {
  return (
    <footer className="min-h-16 border-t border-white/10 bg-brand-header px-4 py-5 text-center text-xs text-on-brand/75 sm:px-6">
      <div className="mx-auto flex min-h-6 max-w-screen-2xl flex-col items-center justify-center gap-2 sm:flex-row sm:gap-3">
        <DbuLogo compact className="h-8 w-10 opacity-90" />
        <span>College of Computing · Debre Berhan University</span>
        <span className="hidden text-on-brand/35 sm:inline" aria-hidden="true">|</span>
        <span>Student Appeal &amp; Grievance Management System</span>
      </div>
    </footer>
  );
}

/**
 * Application shell coordinating the top Navbar, responsive Sidebar, and main content.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isAuthPage = AUTH_PATHS.some((route) => pathname.startsWith(route));
  const showSidebar = Boolean(isAuthenticated && user && !isAuthPage);

  if (isAuthPage) {
    return (
      <div className="flex min-h-screen flex-col bg-page">
        <TopInfoBar />
        <header className="border-b border-white/10 bg-brand-header text-on-brand">
          <div className="relative flex min-h-16 w-full items-center gap-4 px-4 py-2 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 p-1">
                <DbuLogo compact className="h-8 w-10" />
              </div>
              <div className="min-w-0">
                <p className="font-display truncate text-lg font-bold leading-tight text-gold-500 sm:text-xl">
                  Debre Berhan University
                </p>
                <p className="mt-1 truncate text-xs font-medium text-on-brand/90 sm:text-sm">
                  Student Appeal &amp; Grievance Management System
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="relative flex-1 overflow-hidden">
          <div className="relative">{children}</div>
        </main>

        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <TopInfoBar />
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

        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <Footer />
    </div>
  );
}
