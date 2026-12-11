import { GROUP_HINT, GROUP_LABEL } from "@/constants/caseStatus";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DashboardSummary, StatusGroup } from "@/types/case.types";

const GROUPS: { group: StatusGroup; key: keyof DashboardSummary; accent: string }[] = [
  { group: "SUBMITTED", key: "submitted", accent: "border-l-status-submitted-dot" },
  { group: "PENDING", key: "pending", accent: "border-l-warning-500" },
  { group: "RESOLVED", key: "resolved", accent: "border-l-status-resolved-dot" },
  { group: "CLOSED", key: "closed", accent: "border-l-status-closed-dot" },
];

/** Each card doubles as a filter: click to show only those cases, click again to clear. */
export function SummaryCards({
  summary,
  active,
  onSelect,
}: {
  summary: DashboardSummary;
  active: StatusGroup | "ALL";
  onSelect: (group: StatusGroup | "ALL") => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Case summary">
      {GROUPS.map(({ group, key, accent }) => {
        const selected = active === group;
        return (
          <li key={group}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? "ALL" : group)}
              className={`h-full w-full rounded-xl border border-l-4 bg-surface p-4 text-left shadow-sm transition ${accent} ${
                selected ? "border-brand-600 ring-2 ring-brand-600" : "border-neutral-200 hover:border-neutral-300"
              }`}
            >
              <span className="block text-sm font-medium text-neutral-700">{GROUP_LABEL[group]}</span>
              <span className="mt-1 block text-3xl font-bold text-neutral-900">{summary[key]}</span>
              <span className="mt-1 block text-xs text-neutral-600">{GROUP_HINT[group]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function SummaryCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading summary">
      {GROUPS.map(({ group }) => (
        <div key={group} className="rounded-xl border border-neutral-200 bg-surface p-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-3 h-8 w-12" />
          <Skeleton className="mt-3 h-3 w-32" />
        </div>
      ))}
    </div>
  );
}