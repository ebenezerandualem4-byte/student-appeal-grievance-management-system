import { STATUS_GROUP } from "@/constants/caseStatus";
import {
  CURRENT_STUDENT_ID,
  MOCK_CASES,
  type MockCaseRecord,
} from "@/mocks/cases";
import type {
  CaseDetail,
  CaseSummary,
  DashboardSummary,
  ListQuery,
  MockScenario,
  Paginated,
} from "@/types/case.types";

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

/** Only the logged-in student's cases. Authorization lives here, not in the UI. */
function ownedCases(scenario: MockScenario): MockCaseRecord[] {
  if (scenario === "empty") return [];
  return MOCK_CASES.filter((c) => c.ownerId === CURRENT_STUDENT_ID);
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