"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { TopInfoBar } from "@/components/layout/TopInfoBar";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { USE_MOCK } from "@/lib/config";
import { navFor } from "@/lib/navConfig";
import { roleHome, ROLE_LABEL } from "@/lib/roles";
import { FOREIGN_CASE_ID } from "@/mocks/cases";
import { useScenario, withScenario } from "@/lib/mockScenario";
import type { MockScenario } from "@/types/case.types";

const SCENARIOS: { value: MockScenario; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "slow", label: "Slow loading" },
  { value: "empty", label: "No cases" },
  { value: "error", label: "Server error" },
];

/** Demo helper for the student case screens. Remove when the backend is connected. */
function MockScenarioBar() {
  const pathname = usePathname();
  const scenario = useScenario();
  return (
    <div className="border-b border-warning-200 bg-warning-50 text-xs text-warning-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:px-6">
        <strong>Mock data mode</strong>
        <span className="flex flex-wrap items-center gap-1" role="group" aria-label="Preview state">
          {SCENARIOS.map((s) => (
            <Link
              key={s.value}
              href={withScenario(pathname, s.value)}
              aria-current={scenario === s.value ? "true" : undefined}
              className={`rounded px-2 py-1 ${
                scenario === s.value ? "bg-warning-700 text-on-warning-strong" : "underline hover:bg-warning-100"
              }`}
            >
              {s.label}
            </Link>
          ))}
        </span>
        <Link href={withScenario(`/cases/${FOREIGN_CASE_ID}`, scenario)} className="underline hover:bg-amber-100">
          Try opening another student’s case (should be denied)
        </Link>
      </div>
    </div>
  );
}

function Header() {
  const pathname = usePathname();
  const scenario = useScenario();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Close the mobile menu after navigating.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMenuOpen(false);
  }, [pathname]);

  if (!user) return null;
  const items = navFor(user.role);
  const home = roleHome(user.role);

  async function onLogout() {
    setLoggingOut(true);
    await logout();
    setLoggingOut(false);
  }

  return (
    <header className="bg-brand-header text-on-brand">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href={withScenario(home, scenario)} className="font-heading text-base font-bold text-gold-500">
          Debre Berhan University
          <span className="block text-xs font-normal text-on-brand/80">Student Appeal and Grievance System</span>
        </Link>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white hover:bg-white/10 md:hidden"
          aria-expanded={menuOpen}
          aria-controls="main-menu"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>

        <div
          id="main-menu"
          className={`${menuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full z-20 flex-col gap-3 border-t border-white/10 bg-brand-header px-4 py-4 md:static md:flex md:flex-row md:items-center md:gap-4 md:border-0 md:bg-transparent md:p-0`}
        >
          <nav aria-label="Main" className="flex flex-col gap-1 md:flex-row">
            {items.map(({ href, label, icon: Icon, isActive }) => {
              const active = isActive(pathname);
              return (
                <Link
                  key={href}
                  href={withScenario(href, scenario)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-medium ${
                    active ? "text-gold-500" : "text-on-brand/90 hover:text-white"
                  }`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex flex-col gap-3 border-t border-white/10 pt-3 md:flex-row md:items-center md:border-0 md:border-l md:pl-4 md:pt-0">
            <div className="text-sm leading-tight" data-testid="user-chip">
              <span className="block font-medium">{user.fullName}</span>
              <span className="block text-xs text-on-brand/80">{ROLE_LABEL[user.role]}</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={onLogout}
              disabled={loggingOut}
              aria-busy={loggingOut}
              className="border-white/40 bg-transparent text-white hover:bg-white/10"
            >
              {loggingOut ? <Spinner /> : <LogOut size={16} aria-hidden="true" />}
              {loggingOut ? "Logging out…" : "Log out"}
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <TopInfoBar />
      {/* useSearchParams (in useScenario) needs a Suspense boundary */}
      <Suspense fallback={<div className="h-16 bg-brand-header" />}>
        <div className="relative">
          <Header />
        </div>
        {USE_MOCK && user?.role === "STUDENT" && <MockScenarioBar />}
      </Suspense>
      <main id="content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {children}
      </main>
      <footer className="bg-brand-header py-4 text-center text-xs text-on-brand">
        College of Computing, Debre Berhan University
      </footer>
    </div>
  );
}