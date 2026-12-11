"use client";

import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { CaseProgress } from "@/components/cases/CaseProgress";
import {
  DecisionList,
  DocumentList,
  InvestigationSummary,
  Section,
} from "@/components/cases/CaseInfoSections";
import { CaseTimeline } from "@/components/cases/CaseTimeline";
import { StatusBadge } from "@/components/cases/StatusBadge";
import { CaseNotFoundState, ErrorState } from "@/components/ui/StateMessage";
import { Skeleton } from "@/components/ui/Skeleton";
import { progressFor } from "@/constants/caseStatus";
import { useAsync } from "@/hooks/useAsync";
import { formatDate, formatDateTime } from "@/lib/format";
import { getMyCase, NotFoundError } from "@/lib/mockApi";
import { useScenario, withScenario } from "@/lib/mockScenario";

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading case">
      <div className="rounded-xl border border-neutral-200 bg-surface p-5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-3 h-8 w-64" />
        <Skeleton className="mt-6 h-12 w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

export function CaseDetailView({ caseId }: { caseId: string }) {
  const scenario = useScenario();
  const backHref = withScenario("/dashboard", scenario);
  const state = useAsync(() => getMyCase(caseId, scenario), `case:${caseId}:${scenario}`);

  const back = (
    <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> Back to my cases
    </Link>
  );

  if (state.status === "loading") {
    return (
      <div className="space-y-4">
        {back}
        <DetailSkeleton />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="space-y-4">
        {back}
        <div className="rounded-xl border border-neutral-200 bg-surface">
          {state.error instanceof NotFoundError ? (
            <CaseNotFoundState backHref={backHref} />
          ) : (
            <ErrorState message={state.error.message} onRetry={state.retry} />
          )}
        </div>
      </div>
    );
  }

  const c = state.data;
  const { step, finished } = progressFor(c);

  return (
    <div className="space-y-6">
      {back}

      {/* Header */}
      <header className="rounded-xl border border-neutral-200 bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Case number</p>
            <h1 className="font-mono text-2xl font-bold text-brand-900">{c.caseNumber}</h1>
          </div>
          <StatusBadge status={c.status} />
        </div>

        <div className="mt-6">
          <CaseProgress step={step} finished={finished} />
        </div>

        <div className="mt-6 rounded-lg bg-brand-50 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-900">Latest update</p>
          <p className="mt-1 font-medium text-neutral-900">{c.latestUpdate.message}</p>
          <p className="text-xs text-neutral-700">{formatDateTime(c.latestUpdate.date)}</p>
        </div>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Category</dt>
            <dd className="mt-0.5 text-neutral-900">{c.category}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Department</dt>
            <dd className="mt-0.5 text-neutral-900">{c.department}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Submitted</dt>
            <dd className="mt-0.5 text-neutral-900">{formatDate(c.submissionDate)}</dd>
          </div>
        </dl>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Your submission">
            <p className="whitespace-pre-line text-sm text-neutral-800">{c.description}</p>
          </Section>
          <Section title="Supporting documents">
            <DocumentList documents={c.documents} />
          </Section>
          <Section title="Investigation summary">
            <InvestigationSummary investigation={c.investigation} />
          </Section>
          <Section title="Decisions">
            <DecisionList decisions={c.decisions} />
          </Section>
        </div>

        <aside className="lg:col-span-1">
          <Section title="Case history">
            <CaseTimeline events={c.timeline} />
          </Section>
        </aside>
      </div>

      <p className="flex items-center gap-2 text-xs text-neutral-600">
        <Lock size={14} aria-hidden="true" />
        This case is confidential. Only you and the university authorities handling it can see it.
      </p>
    </div>
  );
}