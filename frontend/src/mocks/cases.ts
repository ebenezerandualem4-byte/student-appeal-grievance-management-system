import type { CaseDetail, TimelineEvent } from "@/types/case.types";

// MOCK DATA ONLY. Delete this folder once the backend endpoints exist.

/** Pretend logged-in student. */
export const CURRENT_STUDENT_ID = "stu-001";

/** A case that belongs to a different student. Opening it must be denied. */
export const FOREIGN_CASE_ID = "cs_0008";

export type MockCaseRecord = Omit<CaseDetail, "latestUpdate"> & { ownerId: string };

function ev(
  id: string,
  date: string,
  title: string,
  description?: string,
  status?: TimelineEvent["status"],
): TimelineEvent {
  return { id, date, title, description, status };
}

export const MOCK_CASES: MockCaseRecord[] = [
  {
    id: "cs_0007",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0007",
    category: "Academic-related",
    department: "Software Engineering",
    submissionDate: "2026-12-08T09:14:00+03:00",
    status: "SUBMITTED",
    descriptionPreview: "My final exam script for Software Component Design appears to be marked incorrectly.",
    description:
      "My final exam script for Software Component Design appears to be marked incorrectly. Question 4 was given zero although my answer matches the marking guide. I would like the script to be re-checked.",
    documents: [
      { id: "d1", fileName: "final-exam-script.pdf", mimeType: "application/pdf", fileSizeBytes: 1_842_000, uploadDate: "2026-12-08T09:12:00+03:00" },
      { id: "d2", fileName: "marking-guide-photo.jpg", mimeType: "image/jpeg", fileSizeBytes: 960_000, uploadDate: "2026-12-08T09:13:00+03:00" },
    ],
    investigation: null,
    decisions: [],
    timeline: [
      ev("t1", "2026-12-08T09:12:00+03:00", "Evidence uploaded", "2 supporting files were attached."),
      ev("t2", "2026-12-08T09:14:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0007.", "SUBMITTED"),
      ev("t3", "2026-12-08T09:15:00+03:00", "Sent to the Initial Appeal Committee", "The committee will start its investigation soon."),
    ],
  },
  {
    id: "cs_0006",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0006",
    category: "Staff/personnel misconduct",
    department: "Computer Science",
    submissionDate: "2026-12-02T14:30:00+03:00",
    status: "UNDER_INVESTIGATION",
    descriptionPreview: "A lab instructor refused to explain a grading decision and asked me to leave the lab.",
    description:
      "A lab instructor refused to explain a grading decision during the lab session and asked me to leave the room in front of other students. I would like this behaviour to be reviewed.",
    documents: [
      { id: "d3", fileName: "lab-grade-sheet.png", mimeType: "image/png", fileSizeBytes: 540_000, uploadDate: "2026-12-02T14:28:00+03:00" },
    ],
    investigation: null,
    decisions: [],
    timeline: [
      ev("t1", "2026-12-02T14:28:00+03:00", "Evidence uploaded", "1 supporting file was attached."),
      ev("t2", "2026-12-02T14:30:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0006.", "SUBMITTED"),
      ev("t3", "2026-12-05T10:00:00+03:00", "Investigation started", "The Initial Appeal Committee has begun reviewing your case and evidence.", "UNDER_INVESTIGATION"),
    ],
  },
  {
    id: "cs_0005",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0005",
    category: "Administrative services",
    department: "Software Engineering",
    submissionDate: "2026-11-24T11:05:00+03:00",
    status: "DEPARTMENT_REVIEW",
    descriptionPreview: "My course registration was not recorded even though I paid and registered on time.",
    description:
      "My course registration for the second semester was not recorded even though I completed registration before the deadline. As a result I cannot see two of my courses in the student portal.",
    documents: [
      { id: "d4", fileName: "registration-slip.pdf", mimeType: "application/pdf", fileSizeBytes: 220_000, uploadDate: "2026-11-24T11:03:00+03:00" },
    ],
    investigation: {
      completedOn: "2026-12-01T16:00:00+03:00",
      findings:
        "The committee confirmed that the registration slip is valid and that the courses are missing from the portal record. The case and the report were sent to the department for a decision.",
    },
    decisions: [],
    timeline: [
      ev("t1", "2026-11-24T11:03:00+03:00", "Evidence uploaded", "1 supporting file was attached."),
      ev("t2", "2026-11-24T11:05:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0005.", "SUBMITTED"),
      ev("t3", "2026-11-26T09:30:00+03:00", "Investigation started", "The Initial Appeal Committee began its investigation.", "UNDER_INVESTIGATION"),
      ev("t4", "2026-12-01T16:00:00+03:00", "Investigation completed", "The committee sent its report to the Software Engineering department.", "FORWARDED_TO_DEPARTMENT"),
      ev("t5", "2026-12-03T08:45:00+03:00", "Department review started", "The department is reviewing the report and will record a decision.", "DEPARTMENT_REVIEW"),
    ],
  },
  {
    id: "cs_0004",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0004",
    category: "Academic-related",
    department: "Software Engineering",
    submissionDate: "2026-11-10T09:04:00+03:00",
    status: "COLLEGE_REVIEW",
    descriptionPreview: "Two exam questions were not covered in the course outline and affected my grade.",
    description:
      "Two questions in the mid-semester exam were on topics that were not covered in the course outline or in class. I believe this affected my final grade unfairly and I would like the exam to be reviewed.",
    documents: [
      { id: "d5", fileName: "course-outline.pdf", mimeType: "application/pdf", fileSizeBytes: 410_000, uploadDate: "2026-11-10T09:02:00+03:00" },
      { id: "d6", fileName: "exam-paper.pdf", mimeType: "application/pdf", fileSizeBytes: 1_120_000, uploadDate: "2026-11-10T09:03:00+03:00" },
    ],
    investigation: {
      completedOn: "2026-11-19T15:00:00+03:00",
      findings:
        "The committee compared the exam paper with the course outline and found that one of the two questions was outside the outline. The report was sent to the department.",
    },
    decisions: [
      {
        id: "dc1",
        level: "DEPARTMENT",
        decisionDate: "2026-12-01T13:00:00+03:00",
        outcome: "ESCALATED",
        explanation:
          "The department could not reach a final decision because the instructor and the committee findings disagree. The case was escalated to the College for further review.",
      },
    ],
    timeline: [
      ev("t1", "2026-11-10T09:02:00+03:00", "Evidence uploaded", "2 supporting files were attached."),
      ev("t2", "2026-11-10T09:04:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0004.", "SUBMITTED"),
      ev("t3", "2026-11-14T10:00:00+03:00", "Investigation started", "The Initial Appeal Committee began its investigation.", "UNDER_INVESTIGATION"),
      ev("t4", "2026-11-19T15:00:00+03:00", "Investigation completed", "The committee sent its report to the Software Engineering department.", "FORWARDED_TO_DEPARTMENT"),
      ev("t5", "2026-12-01T13:00:00+03:00", "Department escalated the case", "The case was passed to the College for further review.", "ESCALATED_TO_COLLEGE"),
      ev("t6", "2026-12-04T09:00:00+03:00", "College review started", "The College is reviewing the case and previous decisions.", "COLLEGE_REVIEW"),
    ],
  },
  {
    id: "cs_0003",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0003",
    category: "Facilities and learning environment",
    department: "Information Systems",
    submissionDate: "2026-10-20T10:00:00+03:00",
    status: "RESOLVED_CLOSED",
    descriptionPreview: "The computer lab had no working computers during our scheduled practical sessions.",
    description:
      "For three weeks the computer lab had too few working computers for our scheduled practical sessions, so students had to share machines and could not finish the exercises.",
    documents: [
      { id: "d7", fileName: "lab-photos.jpg", mimeType: "image/jpeg", fileSizeBytes: 2_300_000, uploadDate: "2026-10-20T09:58:00+03:00" },
    ],
    investigation: {
      completedOn: "2026-10-27T12:00:00+03:00",
      findings: "The committee visited the lab and confirmed that 12 of 30 computers were out of service.",
    },
    decisions: [
      {
        id: "dc2",
        level: "DEPARTMENT",
        decisionDate: "2026-11-03T11:00:00+03:00",
        outcome: "RESOLVED",
        explanation:
          "The department approved repairs and arranged extra lab hours for affected students. The case is resolved.",
      },
    ],
    timeline: [
      ev("t1", "2026-10-20T09:58:00+03:00", "Evidence uploaded", "1 supporting file was attached."),
      ev("t2", "2026-10-20T10:00:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0003.", "SUBMITTED"),
      ev("t3", "2026-10-22T09:00:00+03:00", "Investigation started", "The Initial Appeal Committee began its investigation.", "UNDER_INVESTIGATION"),
      ev("t4", "2026-10-27T12:00:00+03:00", "Investigation completed", "The committee sent its report to the Information Systems department.", "FORWARDED_TO_DEPARTMENT"),
      ev("t5", "2026-11-03T11:00:00+03:00", "Department decision recorded", "The department resolved the case.", "RESOLVED_CLOSED"),
      ev("t6", "2026-11-03T11:05:00+03:00", "Case closed", "You can read the decision on this page."),
    ],
  },
  {
    id: "cs_0002",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0002",
    category: "Student rights and privileges",
    department: "Computer Science",
    submissionDate: "2026-09-30T13:20:00+03:00",
    status: "RESOLVED_CLOSED",
    descriptionPreview: "I was not allowed to sit a make-up exam although I had an approved medical excuse.",
    description:
      "I was not allowed to sit a make-up exam although I submitted an approved medical excuse before the exam date. I would like to be given a chance to take the exam.",
    documents: [
      { id: "d8", fileName: "medical-excuse.pdf", mimeType: "application/pdf", fileSizeBytes: 300_000, uploadDate: "2026-09-30T13:18:00+03:00" },
    ],
    investigation: {
      completedOn: "2026-10-08T14:00:00+03:00",
      findings: "The committee verified the medical excuse and confirmed it was submitted before the exam date.",
    },
    decisions: [
      {
        id: "dc3",
        level: "DEPARTMENT",
        decisionDate: "2026-10-15T10:00:00+03:00",
        outcome: "ESCALATED",
        explanation: "The department asked the College to decide because the exam policy needs an interpretation.",
      },
      {
        id: "dc4",
        level: "COLLEGE",
        decisionDate: "2026-10-28T15:30:00+03:00",
        outcome: "RESOLVED",
        explanation:
          "The College approved a make-up exam, to be scheduled within two weeks. The case is resolved.",
      },
    ],
    timeline: [
      ev("t1", "2026-09-30T13:18:00+03:00", "Evidence uploaded", "1 supporting file was attached."),
      ev("t2", "2026-09-30T13:20:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0002.", "SUBMITTED"),
      ev("t3", "2026-10-02T09:00:00+03:00", "Investigation started", "The Initial Appeal Committee began its investigation.", "UNDER_INVESTIGATION"),
      ev("t4", "2026-10-08T14:00:00+03:00", "Investigation completed", "The committee sent its report to the Computer Science department.", "FORWARDED_TO_DEPARTMENT"),
      ev("t5", "2026-10-15T10:00:00+03:00", "Department escalated the case", "The case was passed to the College.", "ESCALATED_TO_COLLEGE"),
      ev("t6", "2026-10-28T15:30:00+03:00", "College decision recorded", "The College resolved the case.", "RESOLVED_CLOSED"),
      ev("t7", "2026-10-28T15:35:00+03:00", "Case closed", "You can read the decision on this page."),
    ],
  },
  {
    id: "cs_0001",
    ownerId: "stu-001",
    caseNumber: "DBU-COC-2026-0001",
    category: "Safety and security",
    department: "Information Technology",
    submissionDate: "2026-08-15T08:40:00+03:00",
    status: "COURT_OUTCOME_RECORDED",
    descriptionPreview: "Repeated threats were made against me on campus after a disagreement over a group project.",
    description:
      "After a disagreement over a group project I received repeated threats on campus. I reported it to the dormitory office but the threats continued.",
    documents: [
      { id: "d9", fileName: "messages-screenshot.png", mimeType: "image/png", fileSizeBytes: 780_000, uploadDate: "2026-08-15T08:38:00+03:00" },
    ],
    investigation: {
      completedOn: "2026-08-22T11:00:00+03:00",
      findings: "The committee found the reported messages credible and sent its report to the department.",
    },
    decisions: [
      { id: "dc5", level: "DEPARTMENT", decisionDate: "2026-08-30T10:00:00+03:00", outcome: "ESCALATED", explanation: "Escalated to the College because of the seriousness of the reported threats." },
      { id: "dc6", level: "COLLEGE", decisionDate: "2026-09-08T10:00:00+03:00", outcome: "ESCALATED", explanation: "Escalated to the Academic Vice President for a university-level review." },
      { id: "dc7", level: "ACADEMIC_VICE_PRESIDENT", decisionDate: "2026-09-18T10:00:00+03:00", outcome: "ESCALATED", explanation: "Escalated to the President for a final university-level decision." },
      { id: "dc8", level: "PRESIDENT", decisionDate: "2026-09-29T10:00:00+03:00", outcome: "REFERRED_TO_COURT", explanation: "Because the matter may involve criminal conduct, the case was referred to the Court." },
    ],
    timeline: [
      ev("t1", "2026-08-15T08:40:00+03:00", "Case submitted", "Your case was registered as DBU-COC-2026-0001.", "SUBMITTED"),
      ev("t2", "2026-08-22T11:00:00+03:00", "Investigation completed", "The committee sent its report to the department.", "FORWARDED_TO_DEPARTMENT"),
      ev("t3", "2026-08-30T10:00:00+03:00", "Department escalated the case", undefined, "ESCALATED_TO_COLLEGE"),
      ev("t4", "2026-09-08T10:00:00+03:00", "College escalated the case", undefined, "ESCALATED_TO_AVP"),
      ev("t5", "2026-09-18T10:00:00+03:00", "Academic VP escalated the case", undefined, "ESCALATED_TO_PRESIDENT"),
      ev("t6", "2026-09-29T10:00:00+03:00", "Case referred to the Court", "The Court handles the matter outside this system.", "REFERRED_TO_COURT"),
      ev("t7", "2026-11-20T09:00:00+03:00", "Court outcome recorded", "The available court outcome was added to your case and the case is closed.", "COURT_OUTCOME_RECORDED"),
    ],
  },
  {
    // Belongs to ANOTHER student. A URL edit to this id must be denied.
    id: FOREIGN_CASE_ID,
    ownerId: "stu-002",
    caseNumber: "DBU-COC-2026-0008",
    category: "Discrimination",
    department: "Software Engineering",
    submissionDate: "2026-12-09T08:00:00+03:00",
    status: "SUBMITTED",
    descriptionPreview: "Another student's confidential case.",
    description: "Another student's confidential case.",
    documents: [],
    investigation: null,
    decisions: [],
    timeline: [ev("t1", "2026-12-09T08:00:00+03:00", "Case submitted", undefined, "SUBMITTED")],
  },
];