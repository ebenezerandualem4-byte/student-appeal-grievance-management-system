import type { CaseStatus } from "@/types/case.types";

export type FieldName = "departmentId" | "categoryId" | "description" | "evidence";
export type FieldErrors = Partial<Record<FieldName, string>>;

/** What the server needs to know about each attached file (no file bytes in the mock). */
export interface EvidenceMeta {
  name: string;
  size: number;
  type: string;
}

/**
 * Body of POST /cases.
 * There is deliberately NO studentId: the server takes the owner from the logged-in session.
 */
export interface SubmitCasePayload {
  departmentId: string;
  categoryId: string;
  description: string;
  evidence: EvidenceMeta[];
  /** Same key on a retry means "same submission": the server must not create a second case. */
  idempotencyKey: string;
}

/** Response of POST /cases (SDD: case ID, case number, submission date, initial status). */
export interface SubmitCaseResult {
  id: string;
  caseNumber: string;
  submissionDate: string; // ISO 8601
  status: CaseStatus;
}