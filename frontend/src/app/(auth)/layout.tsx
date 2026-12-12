import { Suspense } from "react";
import { GuestOnly } from "@/components/auth/GuestOnly";
import { TopInfoBar } from "@/components/layout/TopInfoBar";
import { PageContainer } from "@/components/ui/PageContainer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <TopInfoBar />
      <header className="relative bg-brand-header px-4 py-3 text-center text-on-brand sm:px-6">
        <p className="font-heading text-base font-bold text-gold-500">Debre Berhan University</p>
        <p className="text-xs text-on-brand/80">Student Appeal and Grievance System</p>
        <div className="absolute right-4 top-1/2 -translate-y-1/2 sm:right-6">
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 py-8 sm:py-12">
        <PageContainer width="narrow">
          <div className="rounded-xl border border-neutral-200 bg-surface p-6 shadow-sm sm:p-8">
            {/* useSearchParams in GuestOnly and the forms needs Suspense */}
            <Suspense fallback={null}>
              <GuestOnly>{children}</GuestOnly>
            </Suspense>
          </div>
        </PageContainer>
      </main>
      <footer className="bg-brand-header py-4 text-center text-xs text-on-brand">
        College of Computing, Debre Berhan University
      </footer>
    </div>
  );
}