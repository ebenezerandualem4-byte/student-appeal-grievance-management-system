import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ClipboardCheck, FileText, GitBranch, MessageSquareText, ShieldCheck, Scale, Eye } from 'lucide-react';
import { DbuLogo } from '@/components/ui/DbuLogo';

export const metadata: Metadata = {
  title: 'Student Appeals & Grievances | Debre Berhan University',
  description: 'Learn how to submit and follow a student appeal or grievance at Debre Berhan University.',
};

const steps = [
  { title: 'Submit your case with evidence', text: 'Describe what happened and attach supporting documents.', icon: FileText },
  { title: 'Reviewed by the Department', text: 'The relevant department reviews the submitted case.', icon: ClipboardCheck },
  { title: 'Escalation if needed', text: 'A case may move to a College or higher committee for further review.', icon: GitBranch },
  { title: 'Receive a written decision', text: 'A decision is recorded and shared through the case process.', icon: MessageSquareText },
];

const rights = [
  { title: 'Confidential handling', text: 'Case information is handled through the university review process. [CONFIRM WITH UNIVERSITY: confidentiality and access policy.]', icon: ShieldCheck },
  { title: 'No retaliation', text: 'The university should confirm its protections and reporting process. [CONFIRM WITH UNIVERSITY: non-retaliation policy.]', icon: Scale },
  { title: 'Track your case', text: 'Sign in to view case updates and any written decisions available to you.', icon: Eye },
];

export default function HomePage() {
  return (
    <div>
      <section className="bg-brand-50">
        <div className="mx-auto grid max-w-screen-2xl items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_auto] lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-surface px-3 py-1.5 text-sm font-semibold text-brand-700"><DbuLogo compact className="h-6 w-8" /> Debre Berhan University</p>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">Student Appeals &amp; Grievances, handled fairly and transparently</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-700">Submit a concern, follow its review, and receive updates through a clear university process.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-action px-5 font-semibold text-slate-900 shadow-sm hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link href="/register" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-brand-300 bg-surface px-5 font-semibold text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">Create a student account</Link>
            </div>
            <p className="mt-4 text-sm text-slate-600">Staff: sign in with your university account.</p>
          </div>
          <div aria-hidden="true" className="hidden h-48 w-48 items-center justify-center rounded-[2rem] border border-brand-200 bg-surface text-brand-600 shadow-sm lg:flex"><DbuLogo className="h-32 w-40" /></div>
        </div>
      </section>

      <section aria-labelledby="how-it-works" className="mx-auto max-w-screen-2xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <h2 id="how-it-works" className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {steps.map(({ title, text, icon: Icon }, index) => <li key={title} className="relative rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm">
            <div className="flex items-center gap-3"><span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{index + 1}</span><Icon className="h-5 w-5 text-brand-700" aria-hidden="true" /></div>
            <h3 className="mt-4 font-display text-xl font-bold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-700">{text}</p>
          </li>)}
        </ol>
      </section>

      <section aria-labelledby="rights" className="bg-brand-50">
        <div className="mx-auto max-w-screen-2xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <h2 id="rights" className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">Your rights &amp; confidentiality</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {rights.map(({ title, text, icon: Icon }) => <article key={title} className="rounded-2xl border border-slate-200 bg-surface p-5"><Icon className="h-6 w-6 text-brand-700" aria-hidden="true" /><h3 className="mt-3 font-display text-xl font-bold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-700">{text}</p></article>)}
          </div>
        </div>
      </section>

      <section aria-labelledby="prepare" className="mx-auto grid max-w-screen-2xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-2 sm:py-16 lg:px-8">
        <div><h2 id="prepare" className="font-display text-3xl font-bold text-slate-900">Deadlines &amp; what to prepare</h2><p className="mt-3 text-slate-700">Gather the information below before you begin your submission.</p></div>
        <ul className="grid content-start gap-3 text-slate-800">
          <li className="rounded-xl border border-slate-200 bg-surface p-4">Student ID</li>
          <li className="rounded-xl border border-slate-200 bg-surface p-4">A clear description of what happened</li>
          <li className="rounded-xl border border-slate-200 bg-surface p-4">Relevant evidence files (PDF, JPEG, or PNG; up to 5 files, 10 MB each)</li>
          <li className="rounded-xl border border-warning-200 bg-[var(--status-warning-bg)] p-4 text-[var(--status-warning-fg)]">Appeal deadline: [CONFIRM WITH REGISTRAR: applicable appeal deadline]</li>
        </ul>
      </section>

      <section className="bg-brand-header px-4 py-12 text-slate-900 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-screen-2xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div><h2 className="font-display text-3xl font-bold">Ready to get started?</h2><p className="mt-2 text-slate-900/85">Sign in to submit a case or review its progress.</p></div>
          <div className="flex flex-wrap gap-3"><Link href="/login" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-action px-5 font-semibold text-slate-900 hover:bg-brand-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">Sign in</Link><Link href="/help" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-900/30 px-5 font-semibold hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">Help / FAQ</Link></div>
        </div>
      </section>
    </div>
  );
}
