import { FileText, Image as ImageIcon } from "lucide-react";
import { LEVEL_LABEL } from "@/constants/caseStatus";
import { fileTypeLabel, formatDate, formatFileSize } from "@/lib/format";
import type {
  StudentDecision,
  StudentDocument,
  StudentInvestigationSummary,
} from "@/types/case.types";

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-surface p-5 shadow-sm">
      <h2 className="font-heading text-base font-bold text-neutral-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function DocumentList({ documents }: { documents: StudentDocument[] }) {
  if (documents.length === 0) {
    return <p className="text-sm text-neutral-600">No supporting documents were uploaded.</p>;
  }
  return (
    <ul className="divide-y divide-neutral-100">
      {documents.map((doc) => {
        const Icon = doc.mimeType.startsWith("image/") ? ImageIcon : FileText;
        return (
          <li key={doc.id} className="flex items-center gap-3 py-2.5">
            <Icon size={20} className="shrink-0 text-brand-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900">{doc.fileName}</p>
              <p className="text-xs text-neutral-600">
                {fileTypeLabel(doc.mimeType)} · {formatFileSize(doc.fileSizeBytes)} · Uploaded {formatDate(doc.uploadDate)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function InvestigationSummary({
  investigation,
}: {
  investigation: StudentInvestigationSummary | null;
}) {
  if (!investigation) {
    return (
      <p className="text-sm text-neutral-600">
        The Initial Appeal Committee has not shared investigation findings yet.
      </p>
    );
  }
  return (
    <div>
      <p className="text-sm text-neutral-800">{investigation.findings}</p>
      <p className="mt-2 text-xs text-neutral-600">Completed {formatDate(investigation.completedOn)}</p>
    </div>
  );
}

const OUTCOME: Record<StudentDecision["outcome"], { label: string; classes: string }> = {
  RESOLVED: {
    label: "Resolved",
    classes: "bg-status-resolved-bg text-status-resolved-text ring-status-resolved-border",
  },
  ESCALATED: { label: "Escalated", classes: "bg-warning-50 text-warning-900 ring-warning-200" },
  REFERRED_TO_COURT: {
    label: "Referred to court",
    classes: "bg-status-closed-bg text-status-closed-text ring-status-closed-border",
  },
};

export function DecisionList({ decisions }: { decisions: StudentDecision[] }) {
  if (decisions.length === 0) {
    return <p className="text-sm text-neutral-600">No decision has been recorded yet.</p>;
  }
  return (
    <ul className="space-y-4">
      {decisions.map((d) => (
        <li key={d.id} className="rounded-lg border border-neutral-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-neutral-900">{LEVEL_LABEL[d.level]}</p>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${OUTCOME[d.outcome].classes}`}>
              {OUTCOME[d.outcome].label}
            </span>
          </div>
          <p className="mt-2 text-sm text-neutral-800">{d.explanation}</p>
          <p className="mt-2 text-xs text-neutral-600">Decided {formatDate(d.decisionDate)}</p>
        </li>
      ))}
    </ul>
  );
}