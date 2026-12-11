import { z } from "zod";
import {
  CATEGORIES,
  DEPARTMENTS,
  DESCRIPTION_RULES,
  FILE_RULES,
} from "@/constants/caseOptions";
import type { EvidenceMeta, FieldErrors, FieldName } from "@/types/newCase.types";
import { formatFileSize } from "@/lib/format";

// ONE set of rules used twice: by the form (instant feedback) and by the mock server
// (and later the real Express validator, which should mirror it). Browser checks are
// only convenience; the server must always re-check.

const departmentIds: string[] = DEPARTMENTS.map((d) => d.id);
const categoryIds: string[] = CATEGORIES.map((c) => c.id);

/** Returns a message if the file is not allowed, otherwise null. */
export function validateEvidenceFile(file: EvidenceMeta): string | null {
  if (!FILE_RULES.allowedTypes.includes(file.type)) {
    return `"${file.name}" is not allowed. Attach a PDF, JPG or PNG file.`;
  }
  if (file.size <= 0) return `"${file.name}" is empty.`;
  if (file.size > FILE_RULES.maxSizeBytes) {
    return `"${file.name}" is ${formatFileSize(file.size)}. Files can be up to ${formatFileSize(FILE_RULES.maxSizeBytes)}.`;
  }
  return null;
}

const newCaseSchema = z.object({
  departmentId: z
    .string()
    .min(1, "Select your department.")
    .refine((v) => departmentIds.includes(v), "Select a department from the list."),
  categoryId: z
    .string()
    .min(1, "Select the category that fits your case.")
    .refine((v) => categoryIds.includes(v), "Select a category from the list."),
  description: z
    .string()
    .trim()
    .min(1, "Describe what happened.")
    .min(
      DESCRIPTION_RULES.min,
      `Add more detail. Write at least ${DESCRIPTION_RULES.min} characters so the committee can understand the issue.`,
    )
    .max(
      DESCRIPTION_RULES.max,
      `Shorten your description to ${DESCRIPTION_RULES.max} characters or fewer. You can attach longer material as a document.`,
    ),
  evidence: z
    .array(z.object({ name: z.string().min(1), size: z.number(), type: z.string() }))
    .max(FILE_RULES.maxFiles, `You can attach up to ${FILE_RULES.maxFiles} files.`)
    .superRefine((files, ctx) => {
      for (const file of files) {
        const problem = validateEvidenceFile(file);
        if (problem) {
          ctx.addIssue({ code: "custom", message: problem });
          return;
        }
      }
    })
    .default([]),
});

/** Shown when a field is missing entirely (wrong type), e.g. a tampered request. */
const MISSING: Record<FieldName, string> = {
  departmentId: "Select your department.",
  categoryId: "Select the category that fits your case.",
  description: "Describe what happened.",
  evidence: "The attached files are not valid.",
};

export type ValidationResult =
  | { ok: true; data: z.infer<typeof newCaseSchema> }
  | { ok: false; errors: FieldErrors };

/**
 * Validates form input. Unknown keys (for example a studentId added by someone editing
 * the request) are dropped, never used.
 */
export function validateNewCase(input: unknown): ValidationResult {
  const result = newCaseSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as FieldName | undefined;
    if (!field || !(field in MISSING) || errors[field]) continue; // keep the first message
    errors[field] = issue.code === "invalid_type" ? MISSING[field] : issue.message;
  }
  return { ok: false, errors };
}