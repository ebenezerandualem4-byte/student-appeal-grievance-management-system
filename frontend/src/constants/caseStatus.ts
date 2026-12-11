import type {
  AuthorityLevel,
  CaseDetail,
  CaseStatus,
  StatusGroup,
} from "@/types/case.types";

// Student-friendly wording for each backend status.
export const STATUS_LABEL: Record<CaseStatus, string> = {
  SUBMITTED: "Submitted",
  UNDER_INVESTIGATION: "Under investigation",
  FORWARDED_TO_DEPARTMENT: "Sent to department",
  DEPARTMENT_REVIEW: "Department review",
  ESCALATED_TO_COLLEGE: "Escalated to college",
  COLLEGE_REVIEW: "College review",
  ESCALATED_TO_AVP: "Escalated to Academic VP",
  AVP_REVIEW: "Academic VP review",
  ESCALATED_TO_PRESIDENT: "Escalated to President",
  PRESIDENT_REVIEW: "President review",
  REFERRED_TO_COURT: "Referred to court",
  COURT_OUTCOME_RECORDED: "Closed: court outcome recorded",
  RESOLVED_CLOSED: "Resolved",
};

// ASSUMPTION (confirm with the team): the backend has one "resolved and closed"
// status, so "Resolved" = RESOLVED_CLOSED and "Closed" = COURT_OUTCOME_RECORDED.
// Change the mapping here and every screen follows.
export const STATUS_GROUP: Record<CaseStatus, StatusGroup> = {
  SUBMITTED: "SUBMITTED",
  UNDER_INVESTIGATION: "PENDING",
  FORWARDED_TO_DEPARTMENT: "PENDING",
  DEPARTMENT_REVIEW: "PENDING",
  ESCALATED_TO_COLLEGE: "PENDING",
  COLLEGE_REVIEW: "PENDING",
  ESCALATED_TO_AVP: "PENDING",
  AVP_REVIEW: "PENDING",
  ESCALATED_TO_PRESIDENT: "PENDING",
  PRESIDENT_REVIEW: "PENDING",
  REFERRED_TO_COURT: "PENDING",
  COURT_OUTCOME_RECORDED: "CLOSED",
  RESOLVED_CLOSED: "RESOLVED",
};

export const GROUP_LABEL: Record<StatusGroup, string> = {
  SUBMITTED: "Submitted",
  PENDING: "Pending",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const GROUP_HINT: Record<StatusGroup, string> = {
  SUBMITTED: "Waiting for the committee",
  PENDING: "Being investigated or reviewed",
  RESOLVED: "A decision has been reached",
  CLOSED: "Court outcome recorded",
};

export const LEVEL_LABEL: Record<AuthorityLevel, string> = {
  INITIAL_APPEAL_COMMITTEE: "Initial Appeal Committee",
  DEPARTMENT: "Department",
  COLLEGE: "College",
  ACADEMIC_VICE_PRESIDENT: "Academic Vice President",
  PRESIDENT: "President",
  COURT: "Court",
};

// Case journey shown on the detail page (SRS section 3 workflow).
export const PROGRESS_STEPS = [
  "Submitted",
  "Committee",
  "Department",
  "College",
  "Academic VP",
  "President",
] as const;

const STATUS_STEP: Record<CaseStatus, number> = {
  SUBMITTED: 0,
  UNDER_INVESTIGATION: 1,
  FORWARDED_TO_DEPARTMENT: 2,
  DEPARTMENT_REVIEW: 2,
  ESCALATED_TO_COLLEGE: 3,
  COLLEGE_REVIEW: 3,
  ESCALATED_TO_AVP: 4,
  AVP_REVIEW: 4,
  ESCALATED_TO_PRESIDENT: 5,
  PRESIDENT_REVIEW: 5,
  REFERRED_TO_COURT: 5,
  COURT_OUTCOME_RECORDED: 5,
  RESOLVED_CLOSED: 0, // replaced below using the last decision level
};

const LEVEL_STEP: Partial<Record<AuthorityLevel, number>> = {
  INITIAL_APPEAL_COMMITTEE: 1,
  DEPARTMENT: 2,
  COLLEGE: 3,
  ACADEMIC_VICE_PRESIDENT: 4,
  PRESIDENT: 5,
  COURT: 5,
};

/** Which step of the journey the case has reached, and whether it is finished. */
export function progressFor(detail: Pick<CaseDetail, "status" | "decisions">) {
  const finished =
    detail.status === "RESOLVED_CLOSED" || detail.status === "COURT_OUTCOME_RECORDED";

  if (detail.status === "RESOLVED_CLOSED") {
    const last = detail.decisions[detail.decisions.length - 1];
    const step = last ? (LEVEL_STEP[last.level] ?? 1) : 1;
    return { step, finished };
  }
  return { step: STATUS_STEP[detail.status], finished };
}