"use client";

import { useState } from "react";
import Link from "next/link";
import { FilePlus2, Search, X } from "lucide-react";
import { CaseList, CaseListSkeleton } from "@/components/cases/CaseList";
import { Pagination } from "@/components/cases/Pagination";
import { SummaryCards, SummaryCardsSkeleton } from "@/components/cases/SummaryCards";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, ErrorState, NoResultsState } from "@/components/ui/StateMessage";
import { GROUP_LABEL } from "@/constants/caseStatus";
import { useAsync } from "@/hooks/useAsync";
import { useDebounced } from "@/hooks/useDebounced";
import { getDashboardSummary, listMyCases } from "@/lib/mockApi";
import { useScenario, withScenario } from "@/lib/mockScenario";
import type { StatusGroup } from "@/types/case.types";

const PAGE_SIZE = 5;

export function DashboardView() {
  const scenario = useScenario();
  const [group, setGroup] = useState<StatusGroup | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(search.trim(), 300);

  const summary = useAsync(() => getDashboardSummary(scenario), `summary:${scenario}`);
  const list = useAsync(
    () => listMyCases({ page, pageSize: PAGE_SIZE, group, search: debouncedSearch }, scenario),
    `list:${scenario}:${page}:${group}:${debouncedSearch}`,
  );

  const hasFilters = group !== "ALL" || search.trim() !== "";
  const clearFilters = () => {
    setGroup("ALL");
    setSearch("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-900">My cases</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Follow the progress of your appeals and grievances. Only you can see these cases.
          </p>
        </div>
        <Link href={withScenario("/cases/new", scenario)} className={buttonClasses("primary")}>
          <FilePlus2 size={16} aria-hidden="true" /> Submit a new case
        </Link>
      </div>

      {/* Summary */}
      {summary.status === "loading" && <SummaryCardsSkeleton />}
      {summary.status === "success" && (
        <SummaryCards
          summary={summary.data}
          active={group}
          onSelect={(g) => {
            setGroup(g);
            setPage(1);
          }}
        />
      )}
      {summary.status === "error" && (
        <div className="rounded-xl border border-neutral-200 bg-surface">
          <ErrorState message={summary.error.message} onRetry={summary.retry} />
        </div>
      )}

      {/* Case list */}
      <section className="rounded-xl border border-neutral-200 bg-surface shadow-sm" aria-label="Case list">
        <div className="flex flex-col gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-base font-bold text-neutral-900">Submitted cases</h2>
            {group !== "ALL" && (
              <button
                type="button"
                onClick={() => {
                  setGroup("ALL");
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-900 hover:bg-brand-400/30"
              >
                {GROUP_LABEL[group]}
                <X size={12} aria-hidden="true" />
                <span className="sr-only">Remove filter</span>
              </button>
            )}
          </div>
          <div className="relative w-full sm:max-w-xs">
            <label htmlFor="case-search" className="sr-only">
              Search by case number, category or department
            </label>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="case-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search case number or category"
              className="w-full rounded-lg border border-neutral-300 bg-surface py-2 pl-9 pr-3 text-sm placeholder:text-neutral-500"
            />
          </div>
        </div>

        {list.status === "loading" && <CaseListSkeleton />}

        {list.status === "error" && (
          <ErrorState message={list.error.message} onRetry={list.retry} />
        )}

        {list.status === "success" && list.data.items.length === 0 &&
          (hasFilters ? (
            <NoResultsState onClear={clearFilters} />
          ) : (
            <EmptyState newCaseHref={withScenario("/cases/new", scenario)} />
          ))}

        {list.status === "success" && list.data.items.length > 0 && (
          <>
            <CaseList items={list.data.items} hrefFor={(id) => withScenario(`/cases/${id}`, scenario)} />
            <Pagination
              page={list.data.page}
              pageSize={list.data.pageSize}
              total={list.data.total}
              totalPages={list.data.totalPages}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </div>
  );
}