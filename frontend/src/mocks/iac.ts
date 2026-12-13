import type {
  IacCaseDetail,
  IacCaseSummary,
  IacForwardResult,
  IacInvestigationPayload,
  IacQueueQuery,
  IacReportPayload,
} from "@/types/iac.types";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CASES: IacCaseDetail[] = [
  {
    id: "iac-001",
    caseNumber: "DBU-COC-2026-0007",
    category: "Academic-related",
    department: "Software Engineering",
    targetDepartment: "Software Engineering",
    submissionDate: "2026-12-08T09:14:00+03:00",
    status: "SUBMITTED",
    descriptionPreview:
      "My final exam script for Software Component Design appears to be marked incorrectly.",
    description:
      "My final exam script for Software Component Design appears to be marked incorrectly. Question 4 was given zero although my answer matches the marking guide. I would like the script to be re-checked.",
    evidence: [
      {
        id: "iac-001-e1",
        fileName: "final-exam-script.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 1_842_000,
        uploadDate: "2026-12-08T09:12:00+03:00",
      },
      {
        id: "iac-001-e2",
        fileName: "marking-guide-photo.jpg",
        mimeType: "image/jpeg",
        fileSizeBytes: 960_000,
        uploadDate: "2026-12-08T09:13:00+03:00",
      },
    ],
    investigation: { findings: "", activities: [] },
    report: null,
  },
  {
    id: "iac-002",
    caseNumber: "DBU-COC-2026-0006",
    category: "Staff/personnel misconduct",
    department: "Computer Science",
    targetDepartment: "Computer Science",
    submissionDate: "2026-12-02T14:30:00+03:00",
    status: "UNDER_INVESTIGATION",
    descriptionPreview:
      "A lab instructor refused to explain a grading decision and asked me to leave the lab.",
    description:
      "A lab instructor refused to explain a grading decision during the lab session and asked me to leave the room in front of other students. I would like this behaviour to be reviewed.",
    evidence: [
      {
        id: "iac-002-e1",
        fileName: "lab-grade-sheet.png",
        mimeType: "image/png",
        fileSizeBytes: 540_000,
        uploadDate: "2026-12-02T14:28:00+03:00",
      },
    ],
    investigation: {
      findings: "The instructor's explanation was inconsistent with the recorded grade.",
      activities: [
        {
          id: "iac-002-a1",
          date: "2026-12-05T10:00:00+03:00",
          description: "Reviewed the submitted grade sheet and course record.",
        },
      ],
    },
    report: null,
  },
  {
    id: "iac-003",
    caseNumber: "DBU-COC-2026-0004",
    category: "Administrative services",
    department: "Information Systems",
    targetDepartment: "Information Systems",
    submissionDate: "2026-11-18T08:20:00+03:00",
    status: "FORWARDED_TO_DEPARTMENT",
    descriptionPreview:
      "My course registration was not recorded despite completing registration.",
    description:
      "I completed registration before the deadline, but two courses are missing from the student portal.",
    evidence: [
      {
        id: "iac-003-e1",
        fileName: "registration-slip.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 220_000,
        uploadDate: "2026-11-18T08:18:00+03:00",
      },
    ],
    investigation: {
      findings: "The registration slip was valid and the missing courses were confirmed.",
      activities: [
        {
          id: "iac-003-a1",
          date: "2026-11-21T11:00:00+03:00",
          description: "Verified the registration slip against the portal record.",
        },
      ],
    },
    report: {
      id: "iac-003-r1",
      summary: "Registration evidence was verified.",
      findings: "The registration slip is valid and the courses are absent from the portal.",
      recommendation: "The department should restore the two courses.",
      authorName: "Marta Alemu",
      createdAt: "2026-11-24T13:30:00+03:00",
      updatedAt: "2026-11-24T13:30:00+03:00",
    },
  },
];

function summary(c: IacCaseDetail): IacCaseSummary {
  return {
    id: c.id,
    caseNumber: c.caseNumber,
    category: c.category,
    department: c.department,
    submissionDate: c.submissionDate,
    status: c.status,
    descriptionPreview: c.descriptionPreview,
  };
}

function findCase(id: string): IacCaseDetail {
  const match = CASES.find((c) => c.id === id);
  if (!match) throw new Error("Case not found");
  return match;
}

export async function mockListIacCases(
  query: IacQueueQuery,
): Promise<IacCaseSummary[]> {
  await wait(450);
  const needle = query.search.trim().toLowerCase();
  return CASES.filter(
    (c) =>
      (query.status === "ALL" || c.status === query.status) &&
      (!needle ||
        c.caseNumber.toLowerCase().includes(needle) ||
        c.category.toLowerCase().includes(needle) ||
        c.department.toLowerCase().includes(needle)),
  )
    .sort((a, b) => b.submissionDate.localeCompare(a.submissionDate))
    .map(summary);
}

export async function mockGetIacCase(id: string): Promise<IacCaseDetail> {
  await wait(450);
  return structuredClone(findCase(id));
}

export async function mockSaveIacInvestigation(
  id: string,
  payload: IacInvestigationPayload,
): Promise<IacCaseDetail> {
  await wait(550);
  const c = findCase(id);
  c.investigation = {
    findings: payload.findings,
    activities: payload.activities.map((a, index) => ({
      id: `${id}-a-${Date.now()}-${index}`,
      date: new Date().toISOString(),
      description: a.description,
    })),
  };
  c.status = "UNDER_INVESTIGATION";
  return structuredClone(c);
}

export async function mockSaveIacReport(
  id: string,
  payload: IacReportPayload,
): Promise<IacCaseDetail> {
  await wait(550);
  const c = findCase(id);
  const now = new Date().toISOString();
  c.report = {
    id: c.report?.id ?? `${id}-r-${Date.now()}`,
    ...payload,
    authorName: "Marta Alemu",
    createdAt: c.report?.createdAt ?? now,
    updatedAt: now,
  };
  return structuredClone(c);
}

export async function mockForwardIacCase(
  id: string,
): Promise<IacForwardResult> {
  await wait(650);
  const c = findCase(id);
  if (!c.investigation.findings.trim() || !c.report) {
    throw new Error("Findings and a report are required before forwarding.");
  }
  c.status = "FORWARDED_TO_DEPARTMENT";
  return {
    status: "FORWARDED_TO_DEPARTMENT",
    forwardedAt: new Date().toISOString(),
  };
}
