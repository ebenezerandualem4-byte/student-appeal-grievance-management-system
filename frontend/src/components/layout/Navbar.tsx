'use client';

import React, { useEffect, useState } from 'react';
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
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 16);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-transparent text-on-brand">
      <div
        className={`mx-auto flex min-h-[4.5rem] items-center justify-between gap-4 bg-brand-header px-4 py-3 transition-[max-width,margin,border-radius,box-shadow] duration-300 sm:px-6 lg:px-8 ${
          isScrolled
            ? 'mt-3 max-w-[calc(100%_-_2rem)] rounded-full border border-white/20 shadow-[0_14px_35px_-18px_rgba(2,6,23,0.75)] sm:max-w-[calc(100%_-_3rem)] lg:max-w-[calc(100%_-_4rem)]'
            : 'max-w-screen-2xl rounded-none border-b border-white/10 shadow-[0_10px_30px_-20px_rgba(2,6,23,0.8)]'
        }`}
      >
        <div className="flex items-center gap-3">
          {showMenuButton && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-on-brand/30 text-on-brand transition-colors hover:bg-on-brand/10 lg:hidden"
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
            <DbuLogo compact className="h-9 w-11" />
            <div className="flex flex-col">
                <span className="font-display text-base font-bold leading-tight tracking-tight sm:text-lg">
                Debre Berhan University
              </span>
                <span className="hidden text-[11px] font-medium text-slate-300 sm:block">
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
                className="border border-white/30 text-on-brand hover:bg-white/10"
              >
                <LogOut className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                Logout
              </Button>
            </div>
          ) : (
            <nav aria-label="Authentication navigation" className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-on-brand/90 transition-colors hover:bg-on-brand/10 hover:text-on-brand"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-brand-action px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover"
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
