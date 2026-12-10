'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LogOut, Menu, Scale, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-screen-2xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          {showMenuButton && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden"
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
            className="flex items-center gap-2.5 text-slate-900 hover:opacity-90"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white shadow-xs">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="font-display text-sm font-bold leading-tight tracking-tight sm:text-base">
                DBU SAGMS
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Student Appeal &amp; Grievance System
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {isLoading ? (
            <div
              className="h-8 w-28 animate-pulse rounded-lg bg-slate-200"
              aria-hidden="true"
            />
          ) : isAuthenticated && user ? (
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
                <ShieldCheck
                  className="h-4 w-4 text-brand-600"
                  aria-hidden="true"
                />
                <div className="text-right leading-tight">
                  <p className="text-xs font-semibold text-slate-900">
                    {user.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {getRoleDisplayName(user.role)}
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                isLoading={isLoggingOut}
                loadingText="Signing out..."
              >
                <LogOut className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                Logout
              </Button>
            </div>
          ) : (
            <nav aria-label="Authentication navigation" className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-700"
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
