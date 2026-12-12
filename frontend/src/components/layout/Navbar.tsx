'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DbuLogo } from '@/components/ui/DbuLogo';
import { useAuth } from '@/hooks/useAuth';
import { getRoleDisplayName } from '@/lib/auth';

export interface NavbarProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
  showMenuButton?: boolean;
}

/**
 * Top navigation bar with session-aware auth links, user badge, and logout action.
 */
export function Navbar({
  onToggleMobileMenu,
  isMobileMenuOpen = false,
  showMenuButton = false,
}: NavbarProps) {
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-brand-header text-on-brand shadow-sm">
      <div className="mx-auto flex min-h-16 max-w-screen-2xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          {showMenuButton && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-on-brand/30 text-on-brand hover:bg-on-brand/10 lg:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          )}

          <Link
            href={isAuthenticated ? '/dashboard' : '/login'}
            className="flex items-center gap-2.5 text-on-brand hover:opacity-90"
          >
            <DbuLogo compact />
            <div className="flex flex-col">
              <span className="font-display text-sm font-bold leading-tight tracking-tight sm:text-base">
                Debre Berhan University
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Student Appeal and Grievance System
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {isLoading ? (
            <div
              className="h-8 w-28 animate-pulse rounded-lg bg-on-brand/20"
              aria-hidden="true"
            />
          ) : isAuthenticated && user ? (
            <div className="flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-lg border border-on-brand/20 bg-on-brand/10 px-3 py-1.5 sm:flex">
                <ShieldCheck
                  className="h-4 w-4 text-gold-500"
                  aria-hidden="true"
                />
                <div className="text-right leading-tight">
                    <p className="text-xs font-semibold text-on-brand">
                    {user.fullName}
                  </p>
                    <p className="text-[11px] text-on-brand/80">
                    {getRoleDisplayName(user.role)}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                isLoading={isLoggingOut}
                loadingText="Signing out..."
                className="border border-on-brand/40 text-on-brand hover:bg-on-brand/10"
              >
                <LogOut className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                Logout
              </Button>
            </div>
          ) : (
            <nav aria-label="Authentication navigation" className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-on-brand/90 transition-colors hover:bg-on-brand/10 hover:text-on-brand"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-brand-action px-3.5 py-2 text-sm font-medium text-on-brand shadow-xs transition-colors hover:bg-brand-action-hover"
              >
                Register
              </Link>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
}
