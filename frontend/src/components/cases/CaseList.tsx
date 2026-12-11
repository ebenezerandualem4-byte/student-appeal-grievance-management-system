import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/cases/StatusBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDate } from "@/lib/format";
import type { CaseSummary } from "@/types/case.types";

/** Table on tablet/desktop, stacked cards on phones (NFR-20). */
export function CaseList({
  items,
  hrefFor,
}: {
  items: CaseSummary[];
  hrefFor: (id: string) => string;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Your submitted cases</caption>
          <thead className="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-600">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">Case number</th>
              <th scope="col" className="px-3 py-3 font-semibold">Category</th>
              <th scope="col" className="px-3 py-3 font-semibold">Submitted</th>
              <th scope="col" className="px-3 py-3 font-semibold">Status</th>
              <th scope="col" className="px-3 py-3 font-semibold">Latest update</th>
              <th scope="col" className="w-10 px-3 py-3"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {items.map((c) => (
              <tr key={c.id} className="hover:bg-neutral-50">
                <td className="px-5 py-4 align-top">
                  <Link href={hrefFor(c.id)} className="font-mono text-sm font-semibold text-brand-600 hover:underline">
                    {c.caseNumber}
                  </Link>
                </td>
                <td className="max-w-[16rem] px-3 py-4 align-top">
                  <span className="block font-medium text-neutral-900">{c.category}</span>
                  <span className="mt-0.5 block text-xs text-neutral-600">{c.department}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-4 align-top text-neutral-700">{formatDate(c.submissionDate)}</td>
                <td className="px-3 py-4 align-top"><StatusBadge status={c.status} /></td>
                <td className="max-w-[14rem] px-3 py-4 align-top">
                  <span className="block text-neutral-800">{c.latestUpdate.message}</span>
                  <span className="mt-0.5 block text-xs text-neutral-600">{formatDate(c.latestUpdate.date)}</span>
                </td>
                <td className="px-3 py-4 align-top text-neutral-500">
                  <Link href={hrefFor(c.id)} aria-label={`Open case ${c.caseNumber}`}>
                    <ChevronRight size={18} aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y divide-neutral-100 md:hidden">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={hrefFor(c.id)} className="block px-4 py-4 hover:bg-neutral-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-brand-600">{c.caseNumber}</span>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-2 font-medium text-neutral-900">{c.category}</p>
              <p className="text-xs text-neutral-600">{c.department} · Submitted {formatDate(c.submissionDate)}</p>
              <p className="mt-2 text-sm text-neutral-700">
                <span className="text-neutral-600">Latest: </span>
                {c.latestUpdate.message} ({formatDate(c.latestUpdate.date)})
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CaseListSkeleton() {
  return (
    <div className="divide-y divide-neutral-100" aria-busy="true" aria-label="Loading cases">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2 px-4 py-4 md:flex-row md:items-center md:gap-6 md:px-5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-28 rounded-full" />
        </div>
      ))}
    </div>
  );
}