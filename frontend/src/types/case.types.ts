// Types for the student-facing case tracking screens.
// They mirror what the backend should return (student-safe views only), so the
// mock API can later be swapped for real endpoints without touching components.

export type CaseStatus =
  | "SUBMITTED"
  | "UNDER_INVESTIGATION"
  | "FORWARDED_TO_DEPARTMENT"
  | "DEPARTMENT_REVIEW"
  | "ESCALATED_TO_COLLEGE"
  | "COLLEGE_REVIEW"
  | "ESCALATED_TO_AVP"
  | "AVP_REVIEW"
  | "ESCALATED_TO_PRESIDENT"
  | "PRESIDENT_REVIEW"
  | "REFERRED_TO_COURT"
  | "COURT_OUTCOME_RECORDED"
  | "RESOLVED_CLOSED";

/** Buckets used by the dashboard summary cards and filters. */
export type StatusGroup = "SUBMITTED" | "PENDING" | "RESOLVED" | "CLOSED";

export type AuthorityLevel =
  | "INITIAL_APPEAL_COMMITTEE"
  | "DEPARTMENT"
  | "COLLEGE"
  | "ACADEMIC_VICE_PRESIDENT"
  | "PRESIDENT"
  | "COURT";

export interface LatestUpdate {
  message: string;
  date: string; // ISO 8601
}

/** One row in the student's case list (GET /cases). */
export interface CaseSummary {
  id: string;
  caseNumber: string; // e.g. DBU-COC-2026-0004
  category: string;
  department: string;
  descriptionPreview: string;
  submissionDate: string; // ISO 8601
  status: CaseStatus;
  latestUpdate: LatestUpdate;
}

/** Supporting evidence the student uploaded. Metadata only, no file URL here. */
export interface StudentDocument {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: string;
}

/** Investigation information the SRS permits students to see. */
export interface StudentInvestigationSummary {
  completedOn: string;
  findings: string;
}

export interface StudentDecision {
  id: string;
  level: AuthorityLevel;
  decisionDate: string;
  outcome: "RESOLVED" | "ESCALATED" | "REFERRED_TO_COURT";
  explanation: string;
}

/** Student-safe history entry: no staff names, no internal notes. */
export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description?: string;
  status?: CaseStatus;
}

/** Full case view (GET /cases/:id), only for the owning student. */
export interface CaseDetail extends CaseSummary {
  description: string;
  documents: StudentDocument[];
  investigation: StudentInvestigationSummary | null;
  decisions: StudentDecision[];
  timeline: TimelineEvent[]; // oldest first
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface DashboardSummary {
  total: number;
  submitted: number;
  pending: number;
  resolved: number;
  closed: number;
}

export interface ListQuery {
  page: number;
  pageSize: number;
  group: StatusGroup | "ALL";
  search: string;
}

/** Lets reviewers preview loading / empty / error states with ?mock=... */
export type MockScenario = "normal" | "slow" | "empty" | "error";