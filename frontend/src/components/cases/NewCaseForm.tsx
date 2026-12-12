"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2, Lock, Send } from "lucide-react";
import { CategoryPicker } from "@/components/cases/CategoryPicker";
import { EvidencePicker } from "@/components/cases/EvidencePicker";
import { SubmissionSuccess } from "@/components/cases/SubmissionSuccess";
import { Button, buttonClasses } from "@/components/ui/Button";
import {
  controlClasses,
  describedBy,
  FormField,
} from "@/components/ui/FormField";
import { CATEGORIES, DEPARTMENTS, DESCRIPTION_RULES } from "@/constants/caseOptions";
import { submitCase, ValidationError } from "@/lib/mockApi";
import { useScenario, withScenario } from "@/lib/mockScenario";
import { validateNewCase } from "@/lib/validators/newCase";
import type { FieldErrors, FieldName, SubmitCaseResult } from "@/types/newCase.types";

const FIELD_ORDER: FieldName[] = ["departmentId", "categoryId", "description", "evidence"];

const FIELD_LABEL: Record<FieldName, string> = {
  departmentId: "Department",
  categoryId: "Grievance category",
  description: "Description",
  evidence: "Supporting documents",
};

/** crypto.randomUUID only exists on secure origins (https or localhost). */
function makeKey() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function focusField(field: FieldName) {
  document.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
}

export function NewCaseForm() {
  const scenario = useScenario();
  const dashboardHref = withScenario("/dashboard", scenario);

  const [departmentId, setDepartmentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitCaseResult | null>(null);

  const inFlight = useRef(false); // blocks a second submit before React re-renders
  const idempotencyKey = useRef(makeKey()); // same key on retry = same case, never two
  const summaryRef = useRef<HTMLDivElement>(null);
  const [summaryTick, setSummaryTick] = useState(0);

  // Same rules as the server (src/lib/validators/newCase.ts).
  const validation = useMemo(
    () =>
      validateNewCase({
        departmentId,
        categoryId,
        description,
        evidence: files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
      }),
    [departmentId, categoryId, description, files],
  );
  const clientErrors: FieldErrors = validation.ok ? {} : validation.errors;

  const errors: FieldErrors = {};
  for (const field of FIELD_ORDER) {
    errors[field] = clientErrors[field] ?? serverErrors[field];
  }
  // Errors appear only after the first submit attempt. Showing them on blur would push the
  // buttons down between mouse-down and mouse-up and swallow the user's first click.
  const visibleError = (field: FieldName) => (attempted ? errors[field] : undefined);
  const summaryItems = attempted ? FIELD_ORDER.filter((f) => errors[f]) : [];

  const dirty = Boolean(departmentId || categoryId || description.trim() || files.length);

  // Warn before closing the tab with an unsent case.
  useEffect(() => {
    if (!dirty || result) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, result]);

  // Move focus to the error summary after a failed attempt.
  useEffect(() => {
    if (summaryTick > 0) summaryRef.current?.focus();
  }, [summaryTick]);

  function clearServerError(field: FieldName) {
    setServerErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return; // second click or Enter while a request is running
    setAttempted(true);
    setSubmitError(null);

    if (!validation.ok) {
      setSummaryTick((n) => n + 1);
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      const created = await submitCase(
        { ...validation.data, idempotencyKey: idempotencyKey.current },
        scenario,
      );
      setResult(created);
    } catch (error) {
      if (error instanceof ValidationError) {
        setServerErrors(error.fieldErrors);
        setSummaryTick((n) => n + 1);
      } else {
        setSubmitError(
          error instanceof Error ? error.message : "Something unexpected happened.",
        );
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const resetForm = useCallback(() => {
    setDepartmentId("");
    setCategoryId("");
    setDescription("");
    setFiles([]);
    setAttempted(false);
    setServerErrors({});
    setSubmitError(null);
    setResult(null);
    idempotencyKey.current = makeKey(); // a new case needs a new key
  }, []);

  // Next.js keeps visited pages alive in the background. Without this, coming back to
  // "Submit a case" later would show the OLD confirmation instead of an empty form.
  // Leaving the page after a successful submission clears it. An unfinished draft is kept.
  const submitted = useRef(false);
  useEffect(() => {
    submitted.current = result !== null;
  }, [result]);
  useEffect(
    () => () => {
      if (submitted.current) resetForm();
    },
    [resetForm],
  );

  if (result) {
    return (
      <div className="mx-auto max-w-3xl">
        <SubmissionSuccess
          result={result}
          departmentName={DEPARTMENTS.find((d) => d.id === departmentId)?.name ?? ""}
          categoryName={CATEGORIES.find((c) => c.id === categoryId)?.name ?? ""}
          scenario={scenario}
          onSubmitAnother={resetForm}
        />
      </div>
    );
  }

  const descriptionLength = description.trim().length;
  const descriptionTooLong = descriptionLength > DESCRIPTION_RULES.max;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        href={dashboardHref}
        onClick={(e) => {
          if (dirty && !window.confirm("Leave this page? Your answers will be lost.")) {
            e.preventDefault();
          }
        }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to my cases
      </Link>

      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-900">
          Submit an appeal or grievance
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tell us what happened. Your case goes to the Initial Appeal Committee first. Fields marked
          <span aria-hidden="true" className="text-danger-700"> * </span>
          <span className="sr-only">with an asterisk </span>
          are required.
        </p>
      </div>

      {/* Submission failed (network or server). Nothing was saved. */}
      {submitError && (
        <div role="alert" className="flex gap-3 rounded-xl border border-danger-300 bg-danger-50 p-4 text-sm text-danger-900">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">We could not submit your case</p>
            <p className="mt-0.5">{submitError}</p>
            <p className="mt-1">
              Your answers are still here. It is safe to try again: the same case will not be
              created twice.
            </p>
          </div>
        </div>
      )}

      {/* Validation summary */}
      {summaryItems.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-xl border border-danger-300 bg-danger-50 p-4 text-sm text-danger-900 outline-none focus-visible:ring-2 focus-visible:ring-danger-600"
        >
          <p className="font-semibold">
            {summaryItems.length === 1
              ? "1 answer needs your attention"
              : `${summaryItems.length} answers need your attention`}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {summaryItems.map((field) => (
              <li key={field}>
                <button
                  type="button"
                  onClick={() => focusField(field)}
                  className="text-left underline underline-offset-2 hover:no-underline"
                >
                  {FIELD_LABEL[field]}: {errors[field]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={submitting}
        className="space-y-7 rounded-xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6"
      >
        <FormField
          id="department"
          label="Department"
          required
          hint="Choose the department you belong to."
          error={visibleError("departmentId")}
        >
          <select
            id="department"
            data-field="departmentId"
            value={departmentId}
            disabled={submitting}
            aria-invalid={Boolean(visibleError("departmentId"))}
            aria-describedby={describedBy("department", { hint: true, error: visibleError("departmentId") })}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              clearServerError("departmentId");
            }}
            className={controlClasses(Boolean(visibleError("departmentId")))}
          >
            <option value="">Select a department</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </FormField>

        <CategoryPicker
          value={categoryId}
          disabled={submitting}
          error={visibleError("categoryId")}
          onChange={(id) => {
            setCategoryId(id);
            clearServerError("categoryId");
          }}
        />

        <FormField
          id="description"
          label="Description of the issue"
          required
          hint="Explain what happened, when it happened, and who was involved."
          error={visibleError("description")}
        >
          <textarea
            id="description"
            data-field="description"
            rows={7}
            value={description}
            disabled={submitting}
            placeholder="Describe the issue in your own words"
            aria-invalid={Boolean(visibleError("description"))}
            aria-describedby={`${describedBy("description", { hint: true, error: visibleError("description") })} description-count`}
            onChange={(e) => {
              setDescription(e.target.value);
              clearServerError("description");
            }}
            className={`${controlClasses(Boolean(visibleError("description")))} resize-y`}
          />
          <p
            id="description-count"
            className={`mt-1 text-right text-xs ${descriptionTooLong ? "font-semibold text-danger-700" : "text-slate-600"}`}
          >
            {descriptionLength} / {DESCRIPTION_RULES.max} characters (minimum {DESCRIPTION_RULES.min})
          </p>
        </FormField>

        <div>
          <p className="text-sm font-semibold text-slate-900">
            Supporting documents <span className="font-normal text-slate-600">(optional)</span>
          </p>
          <p className="mt-0.5 text-sm text-slate-600">
            Attach evidence such as screenshots, letters or exam papers.
          </p>
          <div className="mt-2">
            <EvidencePicker
              files={files}
              disabled={submitting}
              error={visibleError("evidence")}
              onChange={(next) => {
                setFiles(next);
                clearServerError("evidence");
              }}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-slate-600">
            <Lock size={14} aria-hidden="true" />
            Only you and the authorities handling your case can see it.
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Link
              href={dashboardHref}
              onClick={(e) => {
                if (dirty && !window.confirm("Cancel and discard your answers?")) e.preventDefault();
              }}
              className={buttonClasses("secondary")}
            >
              Cancel
            </Link>
            <Button type="submit" disabled={submitting} aria-disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Submitting…
                </>
              ) : (
                <>
                  <Send size={16} aria-hidden="true" /> Submit case
                </>
              )}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}