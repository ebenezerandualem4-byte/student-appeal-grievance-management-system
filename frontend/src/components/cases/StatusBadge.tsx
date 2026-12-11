import { STATUS_GROUP, STATUS_LABEL } from "@/constants/caseStatus";
import type { CaseStatus, StatusGroup } from "@/types/case.types";

// Full class names are written out so Tailwind can detect them.
const TONE: Record<StatusGroup, { box: string; dot: string }> = {
  SUBMITTED: {
    box: "bg-status-submitted-bg text-status-submitted-text ring-status-submitted-border",
    dot: "bg-status-submitted-dot",
  },
  PENDING: { box: "bg-warning-50 text-warning-900 ring-warning-200", dot: "bg-warning-500" },
  RESOLVED: {
    box: "bg-status-resolved-bg text-status-resolved-text ring-status-resolved-border",
    dot: "bg-status-resolved-dot",
  },
  CLOSED: {
    box: "bg-status-closed-bg text-status-closed-text ring-status-closed-border",
    dot: "bg-status-closed-dot",
  },
};

/** Text label plus a dot, so status is never conveyed by colour alone. */
export function StatusBadge({ status }: { status: CaseStatus }) {
  const tone = TONE[STATUS_GROUP[status]];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tone.box}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}