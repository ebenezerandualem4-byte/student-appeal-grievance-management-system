'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopInfoBar } from '@/components/layout/TopInfoBar';
import { DbuLogo } from '@/components/ui/DbuLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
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

  const isAuthPage = AUTH_PATHS.some((route) => pathname.startsWith(route));
  const showSidebar = Boolean(isAuthenticated && user && !isAuthPage);

  if (isAuthPage) {
    return (
      <div className="flex min-h-screen flex-col bg-page">
        <TopInfoBar />
        <header className="border-b border-white/10 bg-brand-header text-on-brand">
          <div className="mx-auto flex min-h-[5.25rem] max-w-screen-2xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 p-1.5 sm:h-12 sm:w-16">
                <DbuLogo compact className="h-9 w-12 sm:h-10 sm:w-14" />
              </div>
              <div className="min-w-0">
                <p className="font-display truncate text-lg font-bold leading-tight text-gold-500 sm:text-xl">
                  Debre Berhan University
                </p>
                <p className="mt-1 truncate text-xs font-medium text-slate-200 sm:text-sm">
                  Student Appeal &amp; Grievance Management System
                </p>
              </div>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              <ThemeToggle />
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
