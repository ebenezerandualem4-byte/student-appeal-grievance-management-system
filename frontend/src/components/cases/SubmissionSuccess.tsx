"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy } from "lucide-react";
import { StatusBadge } from "@/components/cases/StatusBadge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { formatDateTime } from "@/lib/format";
import { withScenario } from "@/lib/mockScenario";
import type { MockScenario } from "@/types/case.types";
import type { SubmitCaseResult } from "@/types/newCase.types";

const NEXT_STEPS = [
  "The Initial Appeal Committee reviews your case and investigates.",
  "The committee sends its report to your department for the first decision.",
  "You can follow every update on your case page.",
];

/** Confirmation shown after a successful submission (SDD 6.3.4, FR-09). */
export function SubmissionSuccess({
  result,
  departmentName,
  categoryName,
  scenario,
  onSubmitAnother,
}: {
  result: SubmitCaseResult;
  departmentName: string;
  categoryName: string;
  scenario: MockScenario;
  onSubmitAnother: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);

  // Move focus to the confirmation so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(result.caseNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the number is still on screen to copy by hand.
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-surface p-6 shadow-sm sm:p-8">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-status-resolved-bg text-status-resolved-text">
          <CheckCircle2 size={32} aria-hidden="true" />
        </span>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-4 font-heading text-2xl font-bold text-brand-900 outline-none"
        >
          Your case was submitted
        </h1>
        <p className="mt-1 text-sm text-slate-700">Keep this case number. You can use it to track your case.</p>

        <div role="status" className="mt-5 w-full max-w-md rounded-xl bg-brand-50 px-4 py-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-900">Case number</p>
          <p className="mt-1 break-all font-mono text-2xl font-bold text-brand-900 sm:text-3xl">
            {result.caseNumber}
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={copyNumber}>
            <Copy size={14} aria-hidden="true" /> {copied ? "Copied" : "Copy number"}
          </Button>
        </div>
      </div>

      <dl className="mx-auto mt-6 grid max-w-md gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</dt>
          <dd className="mt-1"><StatusBadge status={result.status} /></dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Submitted</dt>
          <dd className="mt-1 text-slate-900">{formatDateTime(result.submissionDate)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Department</dt>
          <dd className="mt-1 text-slate-900">{departmentName}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Category</dt>
          <dd className="mt-1 text-slate-900">{categoryName}</dd>
        </div>
      </dl>

      <div className="mx-auto mt-6 max-w-md">
        <h2 className="font-heading text-base font-bold text-slate-900">What happens next</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-800">
          {NEXT_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="mt-8 flex flex-col-reverse items-stretch justify-center gap-3 sm:flex-row sm:items-center">
        <Button variant="ghost" onClick={onSubmitAnother}>
          Submit another case
        </Button>
        <Link href={withScenario("/dashboard", scenario)} className={buttonClasses("secondary")}>
          Back to my cases
        </Link>
        <Link href={withScenario(`/cases/${result.id}`, scenario)} className={buttonClasses("primary")}>
          View this case
        </Link>
      </div>
    </div>
  );
}