import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer } from '@/components/layout/PageContainer';

export const metadata: Metadata = {
  title: 'Help & FAQ | DBU Student Appeals and Grievances',
  description: 'Answers about submitting, tracking, and getting support for an appeal or grievance at Debre Berhan University.',
};

const questions = [
  {
    question: 'How do I submit an appeal or grievance?',
    answer: 'Sign in or create a student account, choose Submit Appeal, select the relevant department and grievance category, describe what happened, attach any supporting evidence, and review your summary before submitting. Keep the case number shown on the confirmation screen.',
  },
  {
    question: 'What evidence can I attach?',
    answer: 'The submission form accepts PDF, JPEG, and PNG files. You can attach up to 5 files, with a maximum size of 10 MB per file.',
  },
  {
    question: 'What do the case statuses mean?',
    answer: 'Statuses reflect the current review stage recorded in the system: Submitted (awaiting screening), Under investigation, Department review, College review, AVP review, President review, Court outcome recorded (a decision has been recorded), and Resolved and closed (the case is finalized).',
  },
  {
    question: 'How can I track progress on my case?',
    answer: 'Open My Cases and select your case to view the progress stepper, timeline updates, and any decisions recorded for your account. Review timelines depend on the complexity of the appeal and the reviewing office.',
  },
  {
    question: 'Who can see my case?',
    answer: 'Your case is only visible to you and the authorized university personnel responsible for reviewing and deciding your appeal through the official workflow.',
  },
  {
    question: 'Can I save a copy of my submitted case?',
    answer: 'Yes. Open any case in My Cases and select Print summary to print or save a PDF copy of the case details, timeline, and recorded decisions.',
  },
  {
    question: 'How do I contact support?',
    answer: 'Email the College of Computing at FPR@dbu.edu.et or contact the university office responsible for student appeals and grievances.',
  },
];

export default function HelpPage() {
  return (
    <PageContainer maxWidth="lg" title="Help / FAQ" description="Guidance for submitting and following a student appeal or grievance.">
      <div className="grid gap-3">
        {questions.map(({ question, answer }) => (
          <details key={question} className="group rounded-xl border border-slate-200 bg-surface p-4 open:shadow-sm sm:p-5">
            <summary className="min-h-11 cursor-pointer rounded-lg py-2 pr-2 font-semibold text-slate-900 marker:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
              {question}
            </summary>
            <p className="max-w-3xl pt-3 text-sm leading-6 text-slate-700">{answer}</p>
          </details>
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-3 rounded-xl border border-slate-200 bg-surface p-4 text-sm leading-6 text-slate-700 sm:flex-row sm:items-center sm:justify-between">
        <p>
          Need help?{' '}
          <a
            className="font-semibold text-brand-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-600"
            href="mailto:FPR@dbu.edu.et"
          >
            Email FPR@dbu.edu.et
          </a>
          .
        </p>
        <Link
          href="/cases/new"
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-brand-action px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-action-hover"
        >
          Submit New Appeal
        </Link>
      </div>
    </PageContainer>
  );
}
