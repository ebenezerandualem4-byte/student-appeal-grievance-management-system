"use client";

import { useRef, useState } from "react";
import { FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/FormField";
import { FILE_RULES } from "@/constants/caseOptions";
import { fileTypeLabel, formatFileSize } from "@/lib/format";
import { validateEvidenceFile } from "@/lib/validators/newCase";

/** Optional supporting documents (SDD 6.3.4, FR-08). Rejects bad files immediately. */
export function EvidencePicker({
  files,
  onChange,
  error,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  function addFiles(incoming: FileList | File[]) {
    const next = [...files];
    const problems: string[] = [];

    for (const file of Array.from(incoming)) {
      const duplicate = next.some((f) => f.name === file.name && f.size === file.size);
      if (duplicate) {
        problems.push(`"${file.name}" is already attached.`);
        continue;
      }
      const problem = validateEvidenceFile({ name: file.name, size: file.size, type: file.type });
      if (problem) {
        problems.push(problem);
        continue;
      }
      if (next.length >= FILE_RULES.maxFiles) {
        problems.push(`"${file.name}" was not added. You can attach up to ${FILE_RULES.maxFiles} files.`);
        continue;
      }
      next.push(file);
    }

    setRejected(problems);
    if (next.length !== files.length) onChange(next);
  }

  function remove(index: number) {
    setRejected([]);
    onChange(files.filter((_, i) => i !== index));
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) addFiles(e.dataTransfer.files);
        }}
        className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
          dragging ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-surface"
        }`}
      >
        <Paperclip size={22} className="mx-auto text-brand-600" aria-hidden="true" />
        <p className="mt-2 text-sm text-slate-800">Drag files here, or</p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          disabled={disabled || files.length >= FILE_RULES.maxFiles}
          onClick={() => inputRef.current?.click()}
          data-field="evidence"
          aria-describedby="evidence-hint"
        >
          Choose files
        </Button>
        <p id="evidence-hint" className="mt-2 text-xs text-slate-600">
          {FILE_RULES.label}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={FILE_RULES.accept}
          className="sr-only"
          tabIndex={-1}
          aria-label="Attach supporting documents"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = ""; // lets the same file be picked again after removing it
          }}
        />
      </div>

      {rejected.length > 0 && (
        <ul role="alert" className="mt-2 space-y-1 text-sm text-danger-700">
          {rejected.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      <FieldError id="evidence" message={error} />

      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-surface" aria-label="Attached files">
          {files.map((file, index) => {
            const Icon = file.type.startsWith("image/") ? ImageIcon : FileText;
            return (
              <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 px-3 py-2.5">
                <Icon size={18} className="shrink-0 text-brand-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
                  <p className="text-xs text-slate-600">
                    {fileTypeLabel(file.type)} · {formatFileSize(file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => remove(index)}
                  aria-label={`Remove ${file.name}`}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}