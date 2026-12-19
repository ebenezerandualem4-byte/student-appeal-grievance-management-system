
'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

import { DbuLogo } from '@/components/ui/DbuLogo';
import { useAuth } from '@/hooks/useAuth';

export interface NavbarProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
  showMenuButton?: boolean;
}

function navActionClass(isActive: boolean): string {
  return [
    'inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-sm font-semibold sm:px-3.5',
    'transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
    isActive
      ? 'bg-brand-50 text-brand-700'
      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
  ].join(' ');
}

function brandClass(isScrolled: boolean): string {
  return [
    'mx-auto flex min-h-16 w-full max-w-screen-2xl items-center justify-between px-4 transition-all duration-200 sm:px-6 lg:px-8',
    isScrolled
      ? 'border-b border-slate-200 bg-surface/95 shadow-sm backdrop-blur'
      : 'border-b border-slate-200/80 bg-surface/90 backdrop-blur-sm',
  ].join(' ');
}

export function Navbar({
  onToggleMobileMenu,
  isMobileMenuOpen = false,
  showMenuButton = false,
}: NavbarProps) {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 16);

    handleScroll();

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <header
      className="sticky top-0 z-30 bg-transparent text-slate-900 print:hidden"
      aria-label="Site header"
    >
      <div className={brandClass(isScrolled)}>
        <div className="flex min-w-0 items-center gap-3">
          {showMenuButton && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={
                isMobileMenuOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
              }
              aria-expanded={isMobileMenuOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          )}

          <Link
            href={isAuthenticated ? '/dashboard' : '/'}
            aria-label="Debre Berhan University home"
            className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
          >
            <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-page p-1">
              <DbuLogo compact className="h-8 w-10" />
            </span>

            <span className="min-w-0">
              <span className="block truncate font-display text-base font-bold leading-tight tracking-tight text-slate-900 sm:text-lg">
                Debre Berhan University
              </span>

              <span className="mt-1 hidden truncate text-xs font-medium text-slate-600 sm:block">
                Student Appeal &amp; Grievance Management System
              </span>
            </span>
          </Link>
        </div>

        {!isAuthenticated && (
          <nav
            aria-label="Authentication navigation"
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
            <Link
              href="/login"
              className={navActionClass(pathname === '/login')}
            >
              Sign in
            </Link>

            <Link
              href="/register"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              Register
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
