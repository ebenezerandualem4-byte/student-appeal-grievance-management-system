'use client';

import { useRef } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { validateCourtAttachment } from '@/lib/courtReferral';

export interface OptionalCourtFilePickerProps {
  id: string;
  label: string;
  hint?: string;
  file: File | null;
  error: string | null;
  disabled?: boolean;
  onChange: (file: File | null, error: string | null) => void;
}

/**
 * Reusable optional PDF/JPEG/PNG selector for Court referral and outcome steps.
 */
export function OptionalCourtFilePicker({
  id,
  label,
  hint = 'Optional · PDF, JPEG, or PNG up to 10 MB',
  file,
  error,
  disabled = false,
  onChange,
}: OptionalCourtFilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {label}{' '}
        <span className="font-normal text-slate-500">(optional)</span>
      </label>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          disabled={disabled}
          onChange={(event) => {
            const selected = event.target.files?.[0] ?? null;
            if (!selected) {
              onChange(null, null);
              return;
            }
            const validationError = validateCourtAttachment(selected);
            if (validationError) {
              onChange(null, validationError);
              event.target.value = '';
              return;
            }
            onChange(selected, null);
          }}
          className="sr-only"
        />

        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-surface px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Upload className="h-4 w-4 text-brand-600" aria-hidden="true" />
          {file ? 'Change file' : 'Attach PDF or image'}
        </button>

        {file && (
          <div className="flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
            <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="truncate font-medium">{file.name}</span>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove selected file ${file.name}`}
              onClick={() => {
                if (inputRef.current) inputRef.current.value = '';
                onChange(null, null);
              }}
              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <p className="mt-1 text-xs text-slate-500">{hint}</p>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
