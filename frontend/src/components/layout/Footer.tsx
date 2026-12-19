import Link from 'next/link';

export function Footer() {
  return (
    <footer className="sticky bottom-0 z-20 shrink-0 border-t border-slate-900/15 bg-brand-header text-slate-900 shadow-[0_-8px_24px_-20px_rgba(2,6,23,0.8)] print:hidden">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-900/90">
          <a className="inline-flex min-h-11 items-center underline decoration-slate-900/50 underline-offset-2 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900" href="mailto:FPR@dbu.edu.et">FPR@dbu.edu.et</a>
          <Link className="inline-flex min-h-11 items-center underline decoration-slate-900/50 underline-offset-2 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900" href="/help">Help / FAQ</Link>
        </nav>
        <p className="text-xs text-slate-900/90">© 2026 Debre Berhan University</p>
      </div>
    </footer>
  );
}
