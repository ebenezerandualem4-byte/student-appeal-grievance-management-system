
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

import { DbuLogo } from '@/components/ui/DbuLogo';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useAuth } from '@/hooks/useAuth';

export interface NavbarProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
  showMenuButton?: boolean;
}

function brandClass(isScrolled: boolean): string {
  return [
    'flex min-h-16 w-full items-center justify-between gap-4 bg-brand-header px-4 py-2',
    'transition-[max-width,margin,border-radius,box-shadow] duration-300',
    'sm:px-6 lg:px-8',
    isScrolled
      ? 'mx-auto mt-3 max-w-[calc(100%_-_2rem)] rounded-2xl border border-white/20 shadow-[0_14px_35px_-18px_rgba(2,6,23,0.75)] sm:max-w-[calc(100%_-_3rem)] lg:max-w-[calc(100%_-_4rem)]'
      : 'rounded-none border-b border-white/10 shadow-[0_10px_30px_-20px_rgba(2,6,23,0.8)]',
  ].join(' ');
}

function navActionClass(isActive: boolean): string {
  return [
    'inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-sm font-semibold',
    'transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
    isActive
      ? 'bg-white/15 text-on-brand'
      : 'text-on-brand/85 hover:bg-white/10 hover:text-on-brand',
  ].join(' ');
}

export function Navbar({
  onToggleMobileMenu,
  isMobileMenuOpen = false,
  showMenuButton = false,
}: NavbarProps) {
  const { isAuthenticated } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const pathname = usePathname();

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
      className="sticky top-0 z-30 bg-transparent text-on-brand"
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
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25 text-on-brand transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:hidden"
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
            aria-label="Debre Berhan University home"
            className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 p-1">
              <DbuLogo compact className="h-8 w-10" />
            </span>

            <span className="min-w-0">
              <span className="block truncate font-display text-base font-bold leading-tight tracking-tight sm:text-lg">
                Debre Berhan University
              </span>

              <span className="mt-1 hidden truncate text-xs font-medium text-slate-300 sm:block">
                Student Appeal &amp; Grievance Management System
              </span>
            </span>
          </Link>
        </div>

        {isAuthenticated ? (
          <div className="flex shrink-0 items-center">
            <NotificationBell />
          </div>
        ) : (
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
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-action px-4 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Register
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
