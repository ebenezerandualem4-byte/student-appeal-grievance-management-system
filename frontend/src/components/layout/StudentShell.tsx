"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FilePlus2, UserRound, Mail, MapPin } from "lucide-react";
import { FOREIGN_CASE_ID } from "@/mocks/cases";
import { useScenario, withScenario } from "@/lib/mockScenario";
import type { MockScenario } from "@/types/case.types";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/cases/new", label: "Submit case", icon: FilePlus2 },
  { href: "/profile", label: "Profile", icon: UserRound },
];

function TopInfoBar() {
  return (
    <div className="bg-brand-header text-xs text-on-brand">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
        <span className="inline-flex items-center gap-1.5">
          <MapPin size={14} aria-hidden="true" /> Debre Berhan, Amhara, Ethiopia
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Mail size={14} aria-hidden="true" /> FPR@dbu.edu.et
        </span>
      </div>
    </div>
  );
}

function MainNav() {
  const pathname = usePathname();
  const scenario = useScenario();

  return (
    <header className="bg-brand-header text-on-brand">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link href={withScenario("/dashboard", scenario)} className="font-heading text-base font-bold text-on-brand">
          Debre Berhan University
          <span className="block text-xs font-normal text-on-brand/80">
            Student Appeal and Grievance System
          </span>
        </Link>

        <nav aria-label="Main" className="-mx-1 flex items-center gap-1 overflow-x-auto">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === "/dashboard" && pathname.startsWith("/cases/") && pathname !== "/cases/new");
            return (
              <Link
                key={href}
                href={withScenario(href, scenario)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${
                  active
                    ? "text-on-brand underline decoration-brand-400 decoration-2 underline-offset-8"
                    : "text-on-brand hover:underline"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
            <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

const SCENARIOS: { value: MockScenario; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "slow", label: "Slow loading" },
  { value: "empty", label: "No cases" },
  { value: "error", label: "Server error" },
];

/** Demo helper: lets reviewers preview every state. Remove when the backend is connected. */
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
                scenario === s.value
                  ? "bg-warning-700 text-on-warning-strong"
                  : "underline hover:bg-warning-100"
              }`}
            >
              {s.label}
            </Link>
          ))}
        </span>
        <Link
          href={withScenario(`/cases/${FOREIGN_CASE_ID}`, scenario)}
          className="underline hover:bg-warning-100"
        >
          Try opening another student’s case (should be denied)
        </Link>
      </div>
    </div>
  );
}

export function StudentShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <TopInfoBar />
      {/* useSearchParams needs a Suspense boundary in the App Router */}
      <Suspense fallback={<div className="h-16 bg-brand-header" />}>
        <MainNav />
        <MockScenarioBar />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {children}
      </main>
      <footer className="border-t border-neutral-200 bg-surface py-4 text-center text-xs text-neutral-600">
        College of Computing, Debre Berhan University
      </footer>
    </div>
  );
}