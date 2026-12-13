"use client";

import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { ErrorState } from "@/components/ui/StateMessage";
import { useAsync } from "@/hooks/useAsync";
import { listIacCases } from "@/lib/iacApi";
import { formatDate } from "@/lib/format";
import type { IacCaseStatus, IacQueueQuery } from "@/types/iac.types";

const STATUS_LABEL: Record<IacCaseStatus, string> = {
  SUBMITTED: "Submitted",
  UNDER_INVESTIGATION: "Under investigation",
  FORWARDED_TO_DEPARTMENT: "Forwarded to department",
};

export function IacQueue() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<IacQueueQuery["status"]>("ALL");
  const state = useAsync(
    () => listIacCases({ search, status }),
    `${search}|${status}`,
  );

  return (
    <>
      <div>
        <h1 className="font-heading text-2xl font-bold text-slate-900">
          Initial Appeal Committee queue
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review submitted cases, record investigation findings, and forward completed reports.
        </p>
      </div>

      <div className="mt-6 grid gap-4 rounded-xl border border-neutral-200 bg-surface p-4 sm:grid-cols-[1fr_240px]">
        <Input
          id="iac-search"
          label="Search queue"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Case number, category, or department"
          autoComplete="off"
        />
        <Select
          id="iac-status"
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as IacQueueQuery["status"])}
          options={[
            { value: "ALL", label: "All statuses" },
            { value: "SUBMITTED", label: STATUS_LABEL.SUBMITTED },
            { value: "UNDER_INVESTIGATION", label: STATUS_LABEL.UNDER_INVESTIGATION },
            {
              value: "FORWARDED_TO_DEPARTMENT",
              label: STATUS_LABEL.FORWARDED_TO_DEPARTMENT,
            },
          ]}
        />
      </div>

      {state.status === "loading" && (
        <div className="mt-6 flex items-center justify-center gap-2 py-12 text-sm text-slate-600">
          <Spinner />
          Loading IAC queue…
        </div>
      )}

      {state.status === "error" && (
        <div className="mt-6">
          <ErrorState message={state.error.message} onRetry={state.retry} />
        </div>
      )}

      {state.status === "success" && state.data.length === 0 && (
        <Alert tone="info" title="No cases found" className="mt-6">
          No IAC cases match the current search and status filter.
        </Alert>
      )}

      {state.status === "success" && state.data.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-xl border border-neutral-200 bg-surface">
          <div className="hidden grid-cols-[1.2fr_1fr_1fr_0.8fr_auto] gap-4 border-b border-neutral-200 bg-neutral-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-neutral-600 md:grid">
            <span>Case</span>
            <span>Department</span>
            <span>Submitted</span>
            <span>Status</span>
            <span>Action</span>
          </div>
          {state.data.map((c) => (
            <div
              key={c.id}
              className="grid gap-3 border-b border-neutral-200 px-4 py-4 last:border-0 md:grid-cols-[1.2fr_1fr_1fr_0.8fr_auto] md:items-center"
            >
              <div>
                <p className="font-semibold text-slate-900">{c.caseNumber}</p>
                <p className="mt-1 text-sm text-slate-600">{c.category}</p>
              </div>
              <p className="text-sm text-slate-700">{c.department}</p>
              <p className="text-sm text-slate-700">{formatDate(c.submissionDate)}</p>
              <span className="w-fit rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                {STATUS_LABEL[c.status]}
              </span>
              <Link
                href={`/staff/iac/cases/${encodeURIComponent(c.id)}`}
                className={buttonClasses("secondary", "sm")}
              >
                <Search size={15} aria-hidden="true" />
                Review
              </Link>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
