import { STATUS_GROUP } from "@/constants/caseStatus";
import { CATEGORIES, DEPARTMENTS } from "@/constants/caseOptions";
import {
  CURRENT_STUDENT_ID,
  MOCK_CASES,
  type MockCaseRecord,
} from "@/mocks/cases";
import { validateNewCase } from "@/lib/validators/newCase";
import type {
  CaseDetail,
  CaseSummary,
  DashboardSummary,
  ListQuery,
  MockScenario,
  Paginated,
  TimelineEvent,
} from "@/types/case.types";
import type {
  FieldErrors,
  SubmitCasePayload,
  SubmitCaseResult,
} from "@/types/newCase.types";

// MOCK API. Same shape as the planned endpoints:
//   getDashboardSummary()  ->  GET /api/v1/cases/summary
//   listMyCases(query)     ->  GET /api/v1/cases?page=&pageSize=&group=&search=
//   getMyCase(id)          ->  GET /api/v1/cases/:id
// When the backend is ready, re-implement these three functions with apiClient
// and delete src/mocks. Components do not need to change.

/** Thrown when a case does not exist OR belongs to another student. */
export class NotFoundError extends Error {
  constructor() {
    super("Case not found");
    this.name = "NotFoundError";
  }
}

const MAX_PAGE_SIZE = 20; // the real API should also cap the page size

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function simulateNetwork(scenario: MockScenario) {
  await wait(scenario === "slow" ? 2500 : 500);
  if (scenario === "error") {
    throw new Error("The server could not be reached. Please try again.");
  }
}

/** Cases created through submitCase() during this browser session. */
const createdThisSession = new Set<string>();

/** Only the logged-in student's cases. Authorization lives here, not in the UI. */
function ownedCases(scenario: MockScenario): MockCaseRecord[] {
  const mine = MOCK_CASES.filter((c) => c.ownerId === CURRENT_STUDENT_ID);
  // "empty" = a student with no earlier cases. A case they just submitted still shows.
  return scenario === "empty" ? mine.filter((c) => createdThisSession.has(c.id)) : mine;
}

function toSummary(record: MockCaseRecord): CaseSummary {
  const latest = record.timeline[record.timeline.length - 1];
  return {
    id: record.id,
    caseNumber: record.caseNumber,
    category: record.category,
    department: record.department,
    descriptionPreview: record.descriptionPreview,
    submissionDate: record.submissionDate,
    status: record.status,
    latestUpdate: { message: latest.title, date: latest.date },
  };
}

export async function getDashboardSummary(
  scenario: MockScenario = "normal",
): Promise<DashboardSummary> {
  await simulateNetwork(scenario);
  const cases = ownedCases(scenario);
  const count = (group: string) =>
    cases.filter((c) => STATUS_GROUP[c.status] === group).length;
  return {
    total: cases.length,
    submitted: count("SUBMITTED"),
    pending: count("PENDING"),
    resolved: count("RESOLVED"),
    closed: count("CLOSED"),
  };
}

export async function listMyCases(
  query: ListQuery,
  scenario: MockScenario = "normal",
): Promise<Paginated<CaseSummary>> {
  await simulateNetwork(scenario);

  const pageSize = Math.min(Math.max(query.pageSize, 1), MAX_PAGE_SIZE);
  const needle = query.search.trim().toLowerCase();

  const filtered = ownedCases(scenario)
    .filter((c) => query.group === "ALL" || STATUS_GROUP[c.status] === query.group)
    .filter(
      (c) =>
        !needle ||
        c.caseNumber.toLowerCase().includes(needle) ||
        c.category.toLowerCase().includes(needle) ||
        c.department.toLowerCase().includes(needle),
    )
    .sort((a, b) => b.submissionDate.localeCompare(a.submissionDate));

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(query.page, 1), totalPages);
  const items = filtered.slice((page - 1) * pageSize, page * pageSize).map(toSummary);

  return { items, page, pageSize, total, totalPages };
}

export async function getMyCase(
  id: string,
  scenario: MockScenario = "normal",
): Promise<CaseDetail> {
  await simulateNetwork(scenario);

  // Owner check: a case that exists but belongs to someone else gets the SAME
  // response as a case that does not exist, so IDs cannot be probed.
  const record = ownedCases(scenario).find((c) => c.id === id);
  if (!record) throw new NotFoundError();

  // Build the student-safe view explicitly so internal fields (ownerId) never leak.
  return {
    ...toSummary(record),
    description: record.description,
    documents: record.documents,
    investigation: record.investigation,
    decisions: record.decisions,
    timeline: record.timeline,
  };
}

// ---------------------------------------------------------------------------
// Submit a new case  ->  POST /api/v1/cases   (FR-05, FR-06, FR-07, FR-09; BR-03, BR-04)
// Files are uploaded separately in the real API: POST /api/v1/cases/:id/documents.
// ---------------------------------------------------------------------------

/** The server rejected the input (HTTP 400/422). Carries per-field messages. */
export class ValidationError extends Error {
  constructor(public fieldErrors: FieldErrors) {
    super("Some answers need attention.");
    this.name = "ValidationError";
  }
}

/** idempotencyKey -> result, so a retried request never creates a second case. */
const processedSubmissions = new Map<string, SubmitCaseResult>();

const pad = (n: number, width = 4) => String(n).padStart(width, "0");

/** Real backend: a database sequence plus a UNIQUE constraint on caseNumber. */
function nextCaseSequence(year: number) {
  const prefix = `DBU-COC-${year}-`;
  const used = MOCK_CASES.filter((c) => c.caseNumber.startsWith(prefix)).map((c) =>
    Number(c.caseNumber.slice(prefix.length)),
  );
  return (used.length ? Math.max(...used) : 0) + 1;
}

function nextRecordId() {
  const used = MOCK_CASES.map((c) => Number(c.id.replace("cs_", "")));
  return `cs_${pad(Math.max(...used) + 1)}`;
}

export async function submitCase(
  payload: SubmitCasePayload,
  scenario: MockScenario = "normal",
): Promise<SubmitCaseResult> {
  await simulateNetwork(scenario); // "error" throws here: nothing is saved

  // Retry of a request that already succeeded: return the same case, create nothing.
  const previous = processedSubmissions.get(payload.idempotencyKey);
  if (previous) return previous;

  // The server re-validates everything. Browser validation is only a convenience.
  const parsed = validateNewCase(payload);
  if (!parsed.ok) throw new ValidationError(parsed.errors);
  const { departmentId, categoryId, description, evidence } = parsed.data;

  // The owner ALWAYS comes from the session. A studentId in the request body is
  // never read (the validator drops unknown fields).
  const ownerId = CURRENT_STUDENT_ID;

  const now = new Date();
  const submissionDate = now.toISOString();
  const caseNumber = `DBU-COC-${now.getFullYear()}-${pad(nextCaseSequence(now.getFullYear()))}`;
  const id = nextRecordId();

  const timeline: TimelineEvent[] = [];
  if (evidence.length > 0) {
    timeline.push({
      id: "t-evidence",
      date: submissionDate,
      title: "Evidence uploaded",
      description: `${evidence.length} supporting file${evidence.length === 1 ? " was" : "s were"} attached.`,
    });
  }
  timeline.push(
    {
      id: "t-submitted",
      date: submissionDate,
      title: "Case submitted",
      description: `Your case was registered as ${caseNumber}.`,
      status: "SUBMITTED",
    },
    {
      id: "t-committee",
      date: submissionDate,
      title: "Sent to the Initial Appeal Committee",
      description: "The committee will start its investigation soon.",
    },
  );

  // Build the COMPLETE record first, then store it in one step. In the real API this is
  // one database transaction: case row + first CaseHistory row, or neither.
  const record: MockCaseRecord = {
    id,
    ownerId,
    caseNumber,
    category: CATEGORIES.find((c) => c.id === categoryId)!.name,
    department: DEPARTMENTS.find((d) => d.id === departmentId)!.name,
    submissionDate,
    status: "SUBMITTED", // initial status of the approved workflow
    descriptionPreview: description.length > 100 ? `${description.slice(0, 97)}...` : description,
    description,
    documents: evidence.map((file, i) => ({
      id: `${id}-doc-${i + 1}`,
      fileName: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
      uploadDate: submissionDate,
    })),
    investigation: null,
    decisions: [],
    timeline,
  };
  MOCK_CASES.push(record);
  createdThisSession.add(id);

  const result: SubmitCaseResult = { id, caseNumber, submissionDate, status: "SUBMITTED" };
  processedSubmissions.set(payload.idempotencyKey, result);
  return result;
}