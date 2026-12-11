import { AlertCircle } from "lucide-react";

/** Shared look for text-like controls (select, textarea). */
export function controlClasses(hasError: boolean) {
  return `w-full rounded-lg border bg-surface px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-500 ${
    hasError
      ? "border-danger-600 ring-1 ring-danger-600"
      : "border-neutral-300 hover:border-neutral-400"
  }`;
}

/** Builds the aria-describedby value for a control rendered inside <FormField id=...>. */
export function describedBy(
  id: string,
  { hint, error }: { hint?: boolean; error?: string },
) {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(
    Boolean,
  );
  return ids.length ? ids.join(" ") : undefined;
}

export function RequiredMark() {
  return (
    <>
      <span aria-hidden="true" className="text-danger-700">
        {" "}
        *
      </span>
      <span className="sr-only"> (required)</span>
    </>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={`${id}-error`}
      className="mt-1.5 flex items-start gap-1.5 text-sm text-danger-700"
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function FormField({
  id,
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-neutral-900"
      >
        {label}
        {required && <RequiredMark />}
        {optional && (
          <span className="font-normal text-neutral-600"> (optional)</span>
        )}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-0.5 text-sm text-neutral-600">
          {hint}
        </p>
      )}
      <div className="mt-2">{children}</div>
      <FieldError id={id} message={error} />
    </div>
  );
}
