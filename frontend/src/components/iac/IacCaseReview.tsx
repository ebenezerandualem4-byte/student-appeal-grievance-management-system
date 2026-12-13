"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StateMessage";
import { Textarea } from "@/components/ui/Textarea";
import { useAsync } from "@/hooks/useAsync";
import {
  forwardIacCase,
  getIacCase,
  saveIacInvestigation,
  saveIacReport,
} from "@/lib/iacApi";
import { formatDateTime, formatFileSize, fileTypeLabel } from "@/lib/format";
import type {
  IacCaseDetail,
  IacInvestigationPayload,
  IacReportPayload,
} from "@/types/iac.types";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function IacCaseEditor({
  detail,
  onRefresh,
}: {
  detail: IacCaseDetail;
  onRefresh: () => void;
}) {
  const [activities, setActivities] = useState(
    detail.investigation.activities.length
      ? detail.investigation.activities.map((a) => a.description)
      : [""],
  );
  const [findings, setFindings] = useState(detail.investigation.findings);
  const [report, setReport] = useState<IacReportPayload>({
    summary: detail.report?.summary ?? "",
    findings: detail.report?.findings ?? "",
    recommendation: detail.report?.recommendation ?? "",
  });
  const [activityErrors, setActivityErrors] = useState<Record<number, string>>({});
  const [findingsError, setFindingsError] = useState("");
  const [reportErrors, setReportErrors] = useState<Partial<Record<keyof IacReportPayload, string>>>({});
  const [feedback, setFeedback] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingInvestigation, setSavingInvestigation] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [forwarding, setForwarding] = useState(false);

  function updateActivity(index: number, value: string) {
    setActivities((current) => current.map((a, i) => (i === index ? value : a)));
  }

  async function onSaveInvestigation() {
    const nextActivityErrors: Record<number, string> = {};
    activities.forEach((a, i) => {
      if (!a.trim()) nextActivityErrors[i] = "Describe this investigation activity.";
    });
    const nextFindingsError =
      findings.trim().length < 20
        ? "Enter findings with at least 20 characters."
        : "";
    setActivityErrors(nextActivityErrors);
    setFindingsError(nextFindingsError);
    if (Object.keys(nextActivityErrors).length || nextFindingsError) return;

    const payload: IacInvestigationPayload = {
      activities: activities.map((description) => ({ description: description.trim() })),
      findings: findings.trim(),
    };
    setSavingInvestigation(true);
    setFeedback(null);
    try {
      await saveIacInvestigation(detail.id, payload);
      setFeedback({ tone: "success", message: "Investigation findings saved." });
      onRefresh();
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setSavingInvestigation(false);
    }
  }

  async function onSaveReport() {
    const nextErrors: Partial<Record<keyof IacReportPayload, string>> = {};
    (Object.keys(report) as (keyof IacReportPayload)[]).forEach((field) => {
      if (!report[field].trim()) nextErrors[field] = "This field is required.";
    });
    setReportErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSavingReport(true);
    setFeedback(null);
    try {
      await saveIacReport(detail.id, report);
      setFeedback({ tone: "success", message: "Investigation report saved." });
      onRefresh();
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setSavingReport(false);
    }
  }

  async function onForward() {
    setForwarding(true);
    setFeedback(null);
    try {
      await forwardIacCase(detail.id);
      setForwardOpen(false);
      setFeedback({
        tone: "success",
        message: `Case forwarded to ${detail.targetDepartment}.`,
      });
      onRefresh();
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setForwarding(false);
    }
  }

  const canForward =
    findings.trim().length >= 20 &&
    !!detail.report &&
    detail.status !== "FORWARDED_TO_DEPARTMENT";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-600">{detail.caseNumber}</p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-slate-900">
            Case review
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {detail.category} · {detail.department}
          </p>
        </div>
        <Button
          onClick={() => setForwardOpen(true)}
          disabled={!canForward || forwarding}
        >
          Forward to Department
        </Button>
      </div>

      {feedback && (
        <Alert tone={feedback.tone} className="mt-6">
          {feedback.message}
        </Alert>
      )}

      <section className="mt-6 rounded-xl border border-neutral-200 bg-surface p-5">
        <h2 className="font-heading text-lg font-bold text-slate-900">Case details</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Submitted
            </dt>
            <dd className="mt-1 text-sm text-neutral-900">
              {formatDateTime(detail.submissionDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Target department
            </dt>
            <dd className="mt-1 text-sm text-neutral-900">{detail.targetDepartment}</dd>
          </div>
        </dl>
        <p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-neutral-800">
          {detail.description}
        </p>
      </section>

      <section className="mt-6 rounded-xl border border-neutral-200 bg-surface p-5">
        <h2 className="font-heading text-lg font-bold text-slate-900">Submitted evidence</h2>
        {detail.evidence.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No evidence was submitted.</p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-200">
            {detail.evidence.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{e.fileName}</p>
                  <p className="text-xs text-slate-600">
                    {fileTypeLabel(e.mimeType)} · {formatFileSize(e.fileSizeBytes)} ·{" "}
                    {formatDateTime(e.uploadDate)}
                  </p>
                </div>
                {e.downloadUrl ? (
                  <a
                    href={e.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClasses("secondary", "sm")}
                  >
                    Open evidence
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">Mock evidence metadata</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-neutral-200 bg-surface p-5">
        <h2 className="font-heading text-lg font-bold text-slate-900">
          Investigation activities and findings
        </h2>
        <div className="mt-5 space-y-4">
          {activities.map((activity, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  id={`activity-${index}`}
                  label={`Activity ${index + 1}`}
                  required
                  value={activity}
                  error={activityErrors[index]}
                  onChange={(e) => updateActivity(index, e.target.value)}
                />
              </div>
              {activities.length > 1 && (
                <Button
                  variant="ghost"
                  aria-label={`Remove activity ${index + 1}`}
                  onClick={() =>
                    setActivities((current) => current.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 size={17} aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setActivities((current) => [...current, ""])}
          >
            <Plus size={17} aria-hidden="true" />
            Add activity
          </Button>
          <Textarea
            id="iac-findings"
            label="Investigation findings"
            required
            hint="Record the evidence reviewed and the conclusion reached."
            value={findings}
            error={findingsError}
            onChange={(e) => setFindings(e.target.value)}
          />
          <Button
            onClick={() => void onSaveInvestigation()}
            disabled={savingInvestigation}
            aria-busy={savingInvestigation}
          >
            {savingInvestigation ? "Saving…" : "Save investigation"}
          </Button>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-neutral-200 bg-surface p-5">
        <h2 className="font-heading text-lg font-bold text-slate-900">
          Investigation report
        </h2>
        {detail.report && (
          <p className="mt-1 text-sm text-slate-600">
            By {detail.report.authorName} · Updated {formatDateTime(detail.report.updatedAt)}
          </p>
        )}
        <div className="mt-5 space-y-4">
          <Textarea
            id="report-summary"
            label="Report summary"
            required
            value={report.summary}
            error={reportErrors.summary}
            onChange={(e) => setReport((r) => ({ ...r, summary: e.target.value }))}
          />
          <Textarea
            id="report-findings"
            label="Report findings"
            required
            value={report.findings}
            error={reportErrors.findings}
            onChange={(e) => setReport((r) => ({ ...r, findings: e.target.value }))}
          />
          <Textarea
            id="report-recommendation"
            label="Recommendation"
            required
            value={report.recommendation}
            error={reportErrors.recommendation}
            onChange={(e) =>
              setReport((r) => ({ ...r, recommendation: e.target.value }))
            }
          />
          <Button
            onClick={() => void onSaveReport()}
            disabled={savingReport}
            aria-busy={savingReport}
          >
            {savingReport ? "Saving…" : "Save report"}
          </Button>
        </div>
      </section>

      <Modal
        open={forwardOpen}
        onClose={() => setForwardOpen(false)}
        title="Forward case to Department?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setForwardOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onForward()} disabled={forwarding}>
              {forwarding ? "Forwarding…" : "Confirm forwarding"}
            </Button>
          </>
        }
      >
        The case and investigation report will be forwarded to{" "}
        <strong>{detail.targetDepartment}</strong>.
      </Modal>
    </>
  );
}

export function IacCaseReview({ caseId }: { caseId: string }) {
  const state = useAsync(() => getIacCase(caseId), caseId);

  if (state.status === "loading") return <Skeleton className="h-64 w-full" />;
  if (state.status === "error") {
    return <ErrorState message={state.error.message} onRetry={state.retry} />;
  }

  const detail = state.data;
  const editorKey = `${detail.status}|${detail.investigation.findings}|${detail.report?.updatedAt ?? ""}`;
  return (
    <IacCaseEditor
      key={editorKey}
      detail={detail}
      onRefresh={state.retry}
    />
  );
}
