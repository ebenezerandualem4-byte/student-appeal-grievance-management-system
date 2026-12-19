import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import {
  AccountStatus,
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  DocumentType,
  RoleName,
} from '@prisma/client';
import { caseId, cookieFor, configureTestEnvironment, departmentId } from '../helpers/decision-route-fixtures';

interface JourneyUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  passwordHash: string;
  accountStatus: string;
  roleId: string;
  role: { name: string };
  departmentId: string | null;
  createdAt: Date;
}

interface JourneyCase {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  currentStatus: string;
  currentLevel: string;
  studentId: string;
  departmentId: string;
  categoryId: string;
  submissionDate: Date;
  closedAt: Date | null;
}

interface JourneyHistoryEvent {
  id: string;
  caseId: string;
  userId: string;
  actor: { id: string; name: string };
  eventType: string;
  activityDescription: string;
  previousStatus: string | null;
  newStatus: string;
  activityDate: Date;
}

interface JourneyDocument {
  id: string;
  caseId: string;
  uploadedById: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
}

interface JourneyNotification {
  id: string;
  userId: string;
  caseId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}

const state = vi.hoisted(() => {
  const data = {
    users: new Map<string, JourneyUser>(),
    roles: new Map<string, { id: string; name: string }>(),
    caseRecord: null as JourneyCase | null,
    reports: [] as Array<Record<string, unknown>>,
    decisions: [] as Array<{
      id: string;
      authorityId: string;
      authorityLevel: string;
      outcome: string;
      description: string;
      recommendation?: string;
    }>,
    history: [] as JourneyHistoryEvent[],
    documents: new Map<string, JourneyDocument>(),
    notifications: [] as JourneyNotification[],
    sequence: 0,
    appendHistory(input: Omit<JourneyHistoryEvent, 'id' | 'activityDate' | 'actor'>) {
      const actor = data.users.get(input.userId);
      data.history.push({
        ...input,
        id: `history-${data.history.length + 1}`,
        actor: { id: input.userId, name: actor?.fullName ?? 'Test actor' },
        activityDate: new Date(Date.UTC(2026, 0, 1) + data.sequence++ * 1000),
      });
    },
    addNotification(input: Omit<JourneyNotification, 'id' | 'isRead' | 'createdAt'>) {
      data.notifications.push({
        ...input,
        id: `notification-${data.notifications.length + 1}`,
        isRead: false,
        createdAt: new Date(Date.UTC(2026, 0, 1) + data.sequence++ * 1000),
      });
    },
  };
  return data;
});

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        state.caseRecord?.id === where.id ? state.caseRecord : null,
      ),
    },
    document: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const document = state.documents.get(where.id);
        return document && state.caseRecord
          ? { ...document, case: state.caseRecord }
          : null;
      }),
    },
    decision: { count: vi.fn(async () => 0) },
    caseEscalation: { count: vi.fn(async () => 0) },
    courtReferral: { count: vi.fn(async () => 0) },
  },
}));

vi.mock('../../src/config/supabase', () => ({
  STORAGE_BUCKET: 'case-documents',
  supabase: {},
  supabaseAdmin: {},
  verifyPrivateStorageBucket: vi.fn(),
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: {
    findByEmail: vi.fn(async (email: string) =>
      [...state.users.values()].find((user) => user.email === email) ?? null,
    ),
    findById: vi.fn(async (id: string) => state.users.get(id) ?? null),
    findByStudentIdNumber: vi.fn(async (studentIdNumber: string) => {
      const user = [...state.users.values()].find(
        (candidate) => candidate.studentIdNumber === studentIdNumber,
      );
      return user ? { id: user.id } : null;
    }),
    findRoleByName: vi.fn(async (name: string) => state.roles.get(name) ?? null),
    createStudent: vi.fn(
      async (input: {
        studentIdNumber: string;
        fullName: string;
        email: string;
        passwordHash: string;
        roleId: string;
        departmentId: string;
      }) => {
        const user: JourneyUser = {
          id: 'acceptance-student',
          ...input,
          accountStatus: 'ACTIVE',
          role: { name: 'STUDENT' },
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        };
        state.users.set(user.id, user);
        return user;
      },
    ),
  },
}));

vi.mock('../../src/services/reference.service', () => ({
  referenceService: {
    assertActiveDepartment: vi.fn(async (id: string) => ({
      id,
      name: 'Software Engineering',
      description: null,
    })),
  },
}));

vi.mock('../../src/services/case.service', () => ({
  caseService: {
    submitCase: vi.fn(
      async (
        studentId: string,
        input: { departmentId: string; categoryId: string; description: string },
      ) => {
        const year = new Date().getUTCFullYear();
        const created: JourneyCase = {
          id: caseId,
          caseNumber: `DBU-COC-${year}-0001`,
          title: `${input.description.slice(0, 77).trimEnd()}...`,
          description: input.description,
          currentStatus: 'SUBMITTED',
          currentLevel: 'INITIAL_APPEAL_COMMITTEE',
          studentId,
          departmentId: input.departmentId,
          categoryId: input.categoryId,
          submissionDate: new Date('2026-01-01T00:00:00.000Z'),
          closedAt: null,
        };
        state.caseRecord = created;
        state.appendHistory({
          caseId: created.id,
          userId: studentId,
          eventType: 'CASE_SUBMITTED',
          activityDescription: 'CASE_SUBMITTED: Case submitted by student.',
          previousStatus: null,
          newStatus: 'SUBMITTED',
        });
        state.addNotification({
          userId: studentId,
          caseId: created.id,
          title: 'Case submitted',
          message: `Your case ${created.caseNumber} has been submitted for review.`,
        });
        return { case: created, replayed: false };
      },
    ),
  },
  listCases: vi.fn(async (actor: { id: string }) => ({
    items:
      state.caseRecord?.studentId === actor.id
        ? [state.caseRecord]
        : [],
    meta: {
      page: 1,
      limit: 10,
      totalItems: state.caseRecord?.studentId === actor.id ? 1 : 0,
      totalPages: state.caseRecord?.studentId === actor.id ? 1 : 0,
    },
  })),
  getCaseDetail: vi.fn(async (_actor: { id: string }, id: string) =>
    state.caseRecord?.id === id ? state.caseRecord : null,
  ),
}));

vi.mock('../../src/services/case-history.service', () => ({
  listCaseHistory: vi.fn(async (_actor: { id: string }, id: string, page: number, limit: number) => {
    const events = state.history
      .filter((event) => event.caseId === id)
      .sort((left, right) => left.activityDate.getTime() - right.activityDate.getTime());
    const start = (page - 1) * limit;
    return {
      events: events.slice(start, start + limit),
      pagination: {
        page,
        limit,
        totalItems: events.length,
        totalPages: Math.ceil(events.length / limit),
      },
    };
  }),
}));

vi.mock('../../src/services/document.service', () => ({
  documentService: {
    uploadStudentEvidence: vi.fn(
      async (input: {
        caseId: string;
        studentId: string;
        file?: { originalname: string; mimetype: string; size: number };
      }) => {
        const file = input.file;
        if (!file) {
          throw new Error('Expected the acceptance journey to include evidence.');
        }
        const document: JourneyDocument = {
          id: 'acceptance-evidence',
          caseId: input.caseId,
          uploadedById: input.studentId,
          documentType: 'EVIDENCE',
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileSizeBytes: file.size,
          storagePath: `cases/${input.caseId}/acceptance-evidence.pdf`,
        };
        state.documents.set(document.id, document);
        return {
          id: document.id,
          caseId: document.caseId,
          documentType: document.documentType,
          fileName: document.fileName,
          mimeType: document.mimeType,
          fileSizeBytes: document.fileSizeBytes,
        };
      },
    ),
    getSignedDownloadUrl: vi.fn(async ({ docId }: { docId: string }) => ({
      signedUrl: `https://example.invalid/${docId}`,
      expiresInSeconds: 60,
    })),
  },
}));

vi.mock('../../src/services/iac-investigation.service', () => ({
  createReport: vi.fn(
    async (
      actor: { id: string; role: string },
      id: string,
      input: { summary: string; findings: string },
    ) => {
      const current = state.caseRecord;
      if (!current || current.id !== id || actor.role !== 'INITIAL_APPEAL_COMMITTEE') {
        throw new Error('Unexpected IAC report actor or case in acceptance fixture.');
      }
      const report = {
        id: 'acceptance-investigation-report',
        caseId: id,
        preparedById: actor.id,
        summary: input.summary,
        findings: input.findings,
        reportDate: new Date('2026-01-01T00:00:01.000Z'),
      };
      state.reports.push(report);
      if (current.currentStatus === 'SUBMITTED') {
        current.currentStatus = 'UNDER_INVESTIGATION';
        state.appendHistory({
          caseId: id,
          userId: actor.id,
          eventType: 'INVESTIGATION_CREATED',
          activityDescription: 'INVESTIGATION_CREATED: Investigation started.',
          previousStatus: 'SUBMITTED',
          newStatus: 'UNDER_INVESTIGATION',
        });
        state.addNotification({
          userId: current.studentId,
          caseId: id,
          title: 'Case under investigation',
          message: `Your case ${current.caseNumber} is now under investigation.`,
        });
      }
      state.appendHistory({
        caseId: id,
        userId: actor.id,
        eventType: 'INVESTIGATION_REPORT_CREATED',
        activityDescription: 'INVESTIGATION_REPORT_CREATED: Investigation report created.',
        previousStatus: 'UNDER_INVESTIGATION',
        newStatus: 'UNDER_INVESTIGATION',
      });
      return report;
    },
  ),
  forwardToDepartment: vi.fn(async (actor: { id: string; role: string }, id: string) => {
    const current = state.caseRecord;
    if (
      !current ||
      current.id !== id ||
      actor.role !== 'INITIAL_APPEAL_COMMITTEE' ||
      current.currentLevel !== 'INITIAL_APPEAL_COMMITTEE' ||
      current.currentStatus !== 'UNDER_INVESTIGATION' ||
      state.reports.length === 0
    ) {
      throw new Error('Unexpected IAC forwarding state in acceptance fixture.');
    }
    current.currentStatus = 'FORWARDED_TO_DEPARTMENT';
    current.currentLevel = 'DEPARTMENT';
    state.appendHistory({
      caseId: id,
      userId: actor.id,
      eventType: 'INVESTIGATION_FORWARDED',
      activityDescription: 'INVESTIGATION_FORWARDED: Case forwarded to the department for review.',
      previousStatus: 'UNDER_INVESTIGATION',
      newStatus: 'FORWARDED_TO_DEPARTMENT',
    });
    state.addNotification({
      userId: current.studentId,
      caseId: id,
      title: 'Case forwarded',
      message: `Your case ${current.caseNumber} has been forwarded to Software Engineering for review.`,
    });
    return {
      case: current,
      departmentName: 'Software Engineering',
      reportCount: state.reports.length,
    };
  }),
  listInvestigationReports: vi.fn(async () => state.reports),
}));

vi.mock('../../src/services/decision.service', () => {
  const authorities: Record<
    string,
    {
      level: string;
      stage: string;
      entryStatus: string;
      reviewStatus: string;
      label: string;
      nextLevel?: string;
      nextStatus?: string;
      nextLabel?: string;
    }
  > = {
    DEPARTMENT: {
      level: 'DEPARTMENT',
      stage: 'DEPARTMENT',
      entryStatus: 'FORWARDED_TO_DEPARTMENT',
      reviewStatus: 'DEPARTMENT_REVIEW',
      label: 'Department',
      nextLevel: 'COLLEGE',
      nextStatus: 'ESCALATED_TO_COLLEGE',
      nextLabel: 'College',
    },
    COLLEGE: {
      level: 'COLLEGE',
      stage: 'COLLEGE',
      entryStatus: 'ESCALATED_TO_COLLEGE',
      reviewStatus: 'COLLEGE_REVIEW',
      label: 'College',
      nextLevel: 'ACADEMIC_VICE_PRESIDENT',
      nextStatus: 'ESCALATED_TO_AVP',
      nextLabel: 'Academic Vice President',
    },
    ACADEMIC_VICE_PRESIDENT: {
      level: 'ACADEMIC_VICE_PRESIDENT',
      stage: 'ACADEMIC_VICE_PRESIDENT',
      entryStatus: 'ESCALATED_TO_AVP',
      reviewStatus: 'AVP_REVIEW',
      label: 'Academic Vice President',
      nextLevel: 'PRESIDENT',
      nextStatus: 'ESCALATED_TO_PRESIDENT',
      nextLabel: 'President',
    },
    PRESIDENT: {
      level: 'PRESIDENT',
      stage: 'PRESIDENT',
      entryStatus: 'ESCALATED_TO_PRESIDENT',
      reviewStatus: 'PRESIDENT_REVIEW',
      label: 'President',
    },
  };

  return {
    decisionService: {
      recordDecision: vi.fn(
        async (
          actor: { id: string; role: string },
          id: string,
          input: { outcome: string; description: string; recommendation?: string },
        ) => {
          const current = state.caseRecord;
          const authority = authorities[actor.role];
          if (
            !current ||
            current.id !== id ||
            !authority ||
            current.currentLevel !== authority.stage ||
            current.currentStatus !== authority.entryStatus
          ) {
            throw new Error('Unexpected decision stage in acceptance fixture.');
          }
          current.currentStatus = authority.reviewStatus;
          const decision = {
            id: `acceptance-decision-${state.decisions.length + 1}`,
            caseId: id,
            authorityId: actor.id,
            authorityLevel: authority.level,
            outcome: input.outcome,
            description: input.description,
            recommendation: input.recommendation,
          };
          state.decisions.push(decision);
          state.appendHistory({
            caseId: id,
            userId: actor.id,
            eventType: 'DECISION_RECORDED',
            activityDescription: `DECISION_RECORDED: ${authority.label} decision recorded.`,
            previousStatus: authority.entryStatus,
            newStatus: authority.reviewStatus,
          });
          state.addNotification({
            userId: current.studentId,
            caseId: id,
            title: 'Decision recorded',
            message: `A decision has been recorded for your case ${current.caseNumber} by ${authority.label}.`,
          });
          return decision;
        },
      ),
      escalateCase: vi.fn(
        async (actor: { id: string; role: string }, id: string, reason: string) => {
          const current = state.caseRecord;
          const authority = authorities[actor.role];
          const latestDecision = state.decisions[state.decisions.length - 1];
          if (
            !current ||
            current.id !== id ||
            !authority?.nextLevel ||
            !authority.nextStatus ||
            !authority.nextLabel ||
            current.currentLevel !== authority.stage ||
            current.currentStatus !== authority.reviewStatus ||
            latestDecision?.authorityLevel !== authority.level ||
            latestDecision.outcome !== 'UNRESOLVED_ESCALATE'
          ) {
            throw new Error('Unexpected escalation stage or decision in acceptance fixture.');
          }
          current.currentLevel = authority.nextLevel;
          current.currentStatus = authority.nextStatus;
          state.appendHistory({
            caseId: id,
            userId: actor.id,
            eventType: 'CASE_ESCALATED',
            activityDescription: `CASE_ESCALATED: Case escalated from the ${authority.label} to the ${authority.nextLabel}.`,
            previousStatus: authority.reviewStatus,
            newStatus: authority.nextStatus,
          });
          state.addNotification({
            userId: current.studentId,
            caseId: id,
            title: 'Case escalated',
            message: `Your case ${current.caseNumber} has been escalated to ${authority.nextLabel} for review.`,
          });
          return {
            case: current,
            escalation: {
              id: `acceptance-escalation-${state.history.length}`,
              fromLevel: authority.level,
              toLevel: authority.nextLevel,
              reason,
            },
          };
        },
      ),
      closeCase: vi.fn(async (actor: { id: string; role: string }, id: string) => {
        const current = state.caseRecord;
        const presidentDecision = [...state.decisions]
          .reverse()
          .find((decision) => decision.authorityLevel === 'PRESIDENT');
        if (
          !current ||
          current.id !== id ||
          actor.role !== 'PRESIDENT' ||
          current.currentLevel !== 'PRESIDENT' ||
          current.currentStatus !== 'PRESIDENT_REVIEW' ||
          presidentDecision?.outcome !== 'RESOLVED'
        ) {
          throw new Error('Unexpected closure state in acceptance fixture.');
        }
        current.currentStatus = 'RESOLVED_CLOSED';
        current.currentLevel = 'CLOSED';
        current.closedAt = new Date('2026-01-01T00:00:20.000Z');
        state.appendHistory({
          caseId: id,
          userId: actor.id,
          eventType: 'CASE_CLOSED',
          activityDescription: 'CASE_CLOSED: Case resolved and closed by the President.',
          previousStatus: 'PRESIDENT_REVIEW',
          newStatus: 'RESOLVED_CLOSED',
        });
        state.addNotification({
          userId: current.studentId,
          caseId: id,
          title: 'Case resolved and closed',
          message: `Your case ${current.caseNumber} has been resolved and closed.`,
        });
        return { case: current, decisionId: presidentDecision.id };
      }),
    },
  };
});

vi.mock('../../src/models/notification.model', () => ({
  notificationModel: {
    listByUser: vi.fn(async (userId: string, page: number, limit: number) => {
      const owned = state.notifications
        .filter((notification) => notification.userId === userId)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
      const start = (page - 1) * limit;
      return { notifications: owned.slice(start, start + limit), total: owned.length };
    }),
    countUnread: vi.fn(async (userId: string) =>
      state.notifications.filter(
        (notification) => notification.userId === userId && !notification.isRead,
      ).length,
    ),
    markAsRead: vi.fn(async (userId: string, id: string) => {
      const notification = state.notifications.find(
        (entry) => entry.id === id && entry.userId === userId,
      );
      if (!notification) {
        return null;
      }
      notification.isRead = true;
      return notification;
    }),
  },
}));

let app: Express;

function seedStaff(id: string, role: RoleName, staffDepartmentId: string | null): void {
  state.users.set(id, {
    id,
    studentIdNumber: null,
    fullName: `Acceptance ${role}`,
    email: `${id}@example.invalid`,
    passwordHash: 'not-used-by-this-journey',
    accountStatus: AccountStatus.ACTIVE,
    roleId: `role-${role}`,
    role: { name: role },
    departmentId: staffDepartmentId,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  state.roles.set(role, { id: `role-${role}`, name: role });
}

beforeAll(async () => {
  configureTestEnvironment();
  app = (await import('../../src/app')).default;
});

beforeEach(() => {
  state.users.clear();
  state.roles.clear();
  state.caseRecord = null;
  state.reports.length = 0;
  state.decisions.length = 0;
  state.history.length = 0;
  state.documents.clear();
  state.notifications.length = 0;
  state.sequence = 0;
  vi.clearAllMocks();

  seedStaff('acceptance-iac', RoleName.INITIAL_APPEAL_COMMITTEE, null);
  seedStaff('acceptance-department', RoleName.DEPARTMENT, departmentId);
  seedStaff('acceptance-college', RoleName.COLLEGE, null);
  seedStaff('acceptance-avp', RoleName.ACADEMIC_VICE_PRESIDENT, null);
  seedStaff('acceptance-president', RoleName.PRESIDENT, null);
  seedStaff('acceptance-other-student', RoleName.STUDENT, departmentId);
  state.roles.set(RoleName.STUDENT, { id: 'role-student', name: RoleName.STUDENT });
});

describe('mock-backed backend API acceptance journey', () => {
  it('submits, investigates, escalates through university authorities, and closes one student case', async () => {
    const registration = await request(app)
      .post('/api/v1/auth/register')
      .send({
        studentIdNumber: 'TEST-ISSUE22-01',
        fullName: 'Acceptance Student',
        email: 'acceptance.student@dbu.edu.et',
        departmentId,
        password: 'StrongPassword123!',
      });
    expect(registration.status).toBe(201);
    expect(registration.body.data.role).toBe(RoleName.STUDENT);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'acceptance.student@dbu.edu.et',
        password: 'StrongPassword123!',
      });
    expect(login.status).toBe(200);
    const setCookieHeader = login.headers['set-cookie'] ?? [];
    const setCookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
    const accessCookie = setCookies.find((cookie) => cookie.startsWith('accessToken='));
    expect(accessCookie).toBeDefined();
    const studentCookie = accessCookie!.split(';')[0]!;

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', studentCookie);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('acceptance.student@dbu.edu.et');

    const submission = await request(app)
      .post('/api/v1/cases')
      .set('Cookie', studentCookie)
      .set('Idempotency-Key', 'issue22-acceptance-001')
      .send({
        departmentId,
        categoryId: 'cat-active',
        description:
          'I am appealing an examination result because my submitted coursework was not included.',
      });
    expect(submission.status).toBe(201);
    expect(submission.body.data.id).toBe(caseId);
    expect(submission.body.data.caseNumber).toMatch(
      new RegExp(`^DBU-COC-${new Date().getUTCFullYear()}-\\d{4}$`),
    );
    expect(submission.body.data.currentStatus).toBe(CaseStatus.SUBMITTED);

    const evidence = await request(app)
      .post(`/api/v1/cases/${caseId}/documents`)
      .set('Cookie', studentCookie)
      .attach(
        'file',
        Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n'),
        { filename: 'coursework-evidence.pdf', contentType: 'application/pdf' },
      );
    expect(evidence.status).toBe(201);
    expect(evidence.body.data).toMatchObject({
      caseId,
      documentType: DocumentType.EVIDENCE,
      fileName: 'coursework-evidence.pdf',
    });

    const ownerDownload = await request(app)
      .get(`/api/v1/documents/${evidence.body.data.id}/download`)
      .set('Cookie', studentCookie);
    expect(ownerDownload.status).toBe(200);
    expect(ownerDownload.body.data.expiresInSeconds).toBe(60);

    const otherStudentDownload = await request(app)
      .get(`/api/v1/documents/${evidence.body.data.id}/download`)
      .set('Cookie', cookieFor('acceptance-other-student'));
    expect(otherStudentDownload.status).toBe(403);

    const investigation = await request(app)
      .post(`/api/v1/cases/${caseId}/investigation-reports`)
      .set('Cookie', cookieFor('acceptance-iac'))
      .send({
        summary: 'Coursework review completed.',
        findings: 'The submitted coursework was not included in the original result.',
      });
    expect(investigation.status).toBe(201);
    expect(investigation.body.data.caseId).toBe(caseId);

    const forwarding = await request(app)
      .post(`/api/v1/cases/${caseId}/forward-to-department`)
      .set('Cookie', cookieFor('acceptance-iac'));
    expect(forwarding.status).toBe(200);
    expect(forwarding.body.data.case.currentLevel).toBe(CaseStage.DEPARTMENT);
    expect(forwarding.body.data.case.currentStatus).toBe(CaseStatus.FORWARDED_TO_DEPARTMENT);

    const authoritySteps = [
      {
        role: RoleName.DEPARTMENT,
        userId: 'acceptance-department',
        outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
        level: AuthorityLevel.DEPARTMENT,
        nextLevel: AuthorityLevel.COLLEGE,
      },
      {
        role: RoleName.COLLEGE,
        userId: 'acceptance-college',
        outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
        level: AuthorityLevel.COLLEGE,
        nextLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      },
      {
        role: RoleName.ACADEMIC_VICE_PRESIDENT,
        userId: 'acceptance-avp',
        outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
        level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
        nextLevel: AuthorityLevel.PRESIDENT,
      },
      {
        role: RoleName.PRESIDENT,
        userId: 'acceptance-president',
        outcome: DecisionOutcome.RESOLVED,
        level: AuthorityLevel.PRESIDENT,
      },
    ] as const;

    for (const step of authoritySteps) {
      const decision = await request(app)
        .post(`/api/v1/cases/${caseId}/decisions`)
        .set('Cookie', cookieFor(step.userId))
        .send({
          outcome: step.outcome,
          description: `${step.role} reviewed the appeal.`,
        });
      expect(decision.status).toBe(201);
      expect(decision.body.data.authorityLevel).toBe(step.level);

      if (step.nextLevel) {
        const escalation = await request(app)
          .post(`/api/v1/cases/${caseId}/escalate`)
          .set('Cookie', cookieFor(step.userId))
          .send({ reason: 'Further review is required.' });
        expect(escalation.status).toBe(200);
        expect(escalation.body.data.escalation.toLevel).toBe(step.nextLevel);
      }
    }

    const closure = await request(app)
      .post(`/api/v1/cases/${caseId}/close`)
      .set('Cookie', cookieFor('acceptance-president'));
    expect(closure.status).toBe(200);
    expect(closure.body.data.case.currentStatus).toBe(CaseStatus.RESOLVED_CLOSED);
    expect(closure.body.data.case.currentLevel).toBe(CaseStage.CLOSED);

    const trackedCases = await request(app)
      .get('/api/v1/cases')
      .set('Cookie', studentCookie);
    expect(trackedCases.status).toBe(200);
    expect(trackedCases.body.data).toHaveLength(1);
    expect(trackedCases.body.data[0].id).toBe(caseId);

    const trackedCase = await request(app)
      .get(`/api/v1/cases/${caseId}`)
      .set('Cookie', studentCookie);
    expect(trackedCase.status).toBe(200);
    expect(trackedCase.body.data).toMatchObject({
      id: caseId,
      currentStatus: CaseStatus.RESOLVED_CLOSED,
      currentLevel: CaseStage.CLOSED,
    });

    const history = await request(app)
      .get(`/api/v1/cases/${caseId}/history?limit=20`)
      .set('Cookie', studentCookie);
    expect(history.status).toBe(200);
    const historyEvents = history.body.data as JourneyHistoryEvent[];
    expect(historyEvents).toHaveLength(12);
    expect(
      historyEvents.map((event) => event.newStatus),
    ).toEqual([
      CaseStatus.SUBMITTED,
      CaseStatus.UNDER_INVESTIGATION,
      CaseStatus.UNDER_INVESTIGATION,
      CaseStatus.FORWARDED_TO_DEPARTMENT,
      CaseStatus.DEPARTMENT_REVIEW,
      CaseStatus.ESCALATED_TO_COLLEGE,
      CaseStatus.COLLEGE_REVIEW,
      CaseStatus.ESCALATED_TO_AVP,
      CaseStatus.AVP_REVIEW,
      CaseStatus.ESCALATED_TO_PRESIDENT,
      CaseStatus.PRESIDENT_REVIEW,
      CaseStatus.RESOLVED_CLOSED,
    ]);
    expect(
      historyEvents.every(
        (event, index) =>
          index === 0 ||
          new Date(historyEvents[index - 1]!.activityDate).getTime() <=
            new Date(event.activityDate).getTime(),
      ),
    ).toBe(true);

    const notifications = await request(app)
      .get('/api/v1/notifications?limit=20')
      .set('Cookie', studentCookie);
    expect(notifications.status).toBe(200);
    expect(notifications.body.data.pagination.total).toBe(11);
    const studentNotifications = notifications.body.data.notifications as JourneyNotification[];
    expect(studentNotifications.filter((item) => item.title === 'Decision recorded')).toHaveLength(4);
    expect(studentNotifications.filter((item) => item.title === 'Case escalated')).toHaveLength(3);
    expect(studentNotifications.map((item) => item.title)).toContain('Case resolved and closed');
    expect(
      studentNotifications.every(
        (item) => item.caseId === caseId && item.message.includes(submission.body.data.caseNumber),
      ),
    ).toBe(true);
    expect(studentNotifications.every((item) => !item.isRead)).toBe(true);

    const submissionNotification = studentNotifications.find(
      (item) => item.title === 'Case submitted',
    );
    expect(submissionNotification).toBeDefined();
    const markRead = await request(app)
      .patch(`/api/v1/notifications/${submissionNotification!.id}/read`)
      .set('Cookie', studentCookie);
    expect(markRead.status).toBe(200);
    expect(markRead.body.data.isRead).toBe(true);

    const unreadCount = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Cookie', studentCookie);
    expect(unreadCount.status).toBe(200);
    expect(unreadCount.body.data.unreadCount).toBe(10);
  });
});
