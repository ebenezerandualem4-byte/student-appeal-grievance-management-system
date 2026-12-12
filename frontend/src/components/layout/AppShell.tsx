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
        <header className="relative bg-brand-header px-4 py-4 text-center text-on-brand sm:px-6">
          <div className="flex items-center justify-center gap-3">
            <DbuLogo compact />
            <p className="font-display text-base font-bold text-gold-500 sm:text-lg">
              Debre Berhan University
            </p>
          </div>
          <p className="mt-1 text-xs text-on-brand/80">
            Student Appeal and Grievance Management System
          </p>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 sm:right-6">
            <ThemeToggle />
          </div>
        </header>

        <main className="relative flex-1 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-brand-100/70 blur-3xl dark:bg-brand-900/30"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-brand-50 blur-3xl dark:bg-brand-900/20"
          />
          <div className="relative">{children}</div>
        </main>

        <footer className="flex items-center justify-center gap-2 bg-brand-header py-4 text-center text-xs text-on-brand">
          <DbuLogo compact />
          <span>College of Computing, Debre Berhan University</span>
        </footer>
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
      <footer className="flex items-center justify-center gap-2 bg-brand-header py-4 text-center text-xs text-on-brand">
        <DbuLogo compact />
        <span>College of Computing, Debre Berhan University</span>
      </footer>
    </div>
  );
}
