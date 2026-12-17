import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import {
  AccountStatus,
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  RoleName,
} from '@prisma/client';
import type { Express } from 'express';

const { findByIdMock, findCaseMock, recordDecisionMock, escalateMock, closeMock } = vi.hoisted(
  () => ({
    findByIdMock: vi.fn(),
    findCaseMock: vi.fn(),
    recordDecisionMock: vi.fn(),
    escalateMock: vi.fn(),
    closeMock: vi.fn(),
  }),
);

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: findByIdMock },
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: { case: { findUnique: findCaseMock } },
}));

vi.mock('../../src/services/decision.service', () => ({
  decisionService: {
    recordDecision: recordDecisionMock,
    escalateCase: escalateMock,
    closeCase: closeMock,
  },
}));

let app: Express;

const caseId = 'clx1234567890abcdefghij';
const departmentId = 'dept-1';
const departmentUserId = 'department-db-user';
const collegeUserId = 'college-db-user';
const avpUserId = 'avp-db-user';
const presidentUserId = 'president-db-user';
const JWT_SECRET = 'test-access-secret-16chars';

const activeDepartmentUser = {
  id: departmentUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId,
  role: { name: RoleName.DEPARTMENT },
};

const activeCollegeUser = {
  id: collegeUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.COLLEGE },
};

const activeAvpUser = {
  id: avpUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.ACADEMIC_VICE_PRESIDENT },
};

const activePresidentUser = {
  id: presidentUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.PRESIDENT },
};

const activeStudentUser = {
  id: 'student-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.STUDENT },
};

const activeIacUser = {
  id: 'iac-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
};

const activeAdminUser = {
  id: 'admin-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.SYSTEM_ADMIN },
};

const nonAuthorityUsers = [activeStudentUser, activeIacUser, activeAdminUser];

function cookieFor(userId: string): string[] {
  const token = jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
  return [`accessToken=${token}`];
}

function setCase(
  stage: CaseStage,
  status: CaseStatus,
  overrides: Record<string, unknown> = {},
): void {
  findCaseMock.mockResolvedValue({
    id: caseId,
    studentId: 'student-db-user',
    departmentId,
    currentStatus: status,
    currentLevel: stage,
    ...overrides,
  });
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = JWT_SECRET;
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

  app = (await import('../../src/app')).default;
});

beforeEach(() => {
  vi.resetAllMocks();
  findByIdMock.mockResolvedValue(activeDepartmentUser);
  setCase(CaseStage.DEPARTMENT, CaseStatus.FORWARDED_TO_DEPARTMENT);
});

describe('POST /api/v1/cases/:id/decisions', () => {
  const url = `/api/v1/cases/${caseId}/decisions`;

  it('records a Department decision from validated input', async () => {
    const decision = {
      id: 'decision-1',
      caseId,
      authorityLevel: 'DEPARTMENT',
      outcome: DecisionOutcome.RESOLVED,
      description: 'Reviewed.',
      recommendation: null,
    };
    recordDecisionMock.mockResolvedValue(decision);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({
        outcome: DecisionOutcome.RESOLVED,
        description: '  Reviewed.  ',
        recommendation: '  Approve.  ',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      message: 'Department decision recorded successfully',
      data: decision,
    });
    expect(recordDecisionMock).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
      {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        recommendation: 'Approve.',
      },
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.ESCALATED_TO_COLLEGE,
      level: AuthorityLevel.COLLEGE,
      message: 'College decision recorded successfully',
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      message: 'Academic Vice President decision recorded successfully',
    },
    {
      label: 'President',
      user: activePresidentUser,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      level: AuthorityLevel.PRESIDENT,
      message: 'President decision recorded successfully',
    },
  ])(
    'records a $label decision only while the case is at the $label stage',
    async ({ user, stage, status, level, message }) => {
      findByIdMock.mockResolvedValue(user);
      setCase(stage, status);
      const decision = {
        id: `${level.toLowerCase()}-decision`,
        caseId,
        authorityId: user.id,
        authorityLevel: level,
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        recommendation: null,
      };
      recordDecisionMock.mockResolvedValue(decision);

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: '  Reviewed.  ' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ success: true, message, data: decision });
      expect(recordDecisionMock).toHaveBeenCalledWith(
        { id: user.id, role: user.role.name, departmentId: null },
        caseId,
        { outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' },
      );
    },
  );

  it('rejects roles without decision authority', async () => {
    for (const user of nonAuthorityUsers) {
      findByIdMock.mockResolvedValue(user);

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects upper authorities acting on a case outside their own stage', async () => {
    const crossStageCases = [
      {
        user: activeCollegeUser,
        stage: CaseStage.DEPARTMENT,
        status: CaseStatus.DEPARTMENT_REVIEW,
      },
      {
        user: activeCollegeUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.PRESIDENT,
        status: CaseStatus.PRESIDENT_REVIEW,
      },
      {
        user: activePresidentUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
      },
      {
        user: activePresidentUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      findByIdMock.mockResolvedValue(entry.user);
      setCase(entry.stage, entry.status);

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(entry.user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects a case from another department', async () => {
    setCase(CaseStage.DEPARTMENT, CaseStatus.FORWARDED_TO_DEPARTMENT, {
      departmentId: 'dept-2',
    });

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects an outcome only available to higher authorities', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ outcome: DecisionOutcome.REFER_TO_COURT, description: 'Refer.' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects REFER_TO_COURT from the President decision endpoint', async () => {
    findByIdMock.mockResolvedValue(activePresidentUser);
    setCase(CaseStage.PRESIDENT, CaseStatus.ESCALATED_TO_PRESIDENT);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(presidentUserId))
      .send({ outcome: DecisionOutcome.REFER_TO_COURT, description: 'Refer.' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied authority level', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        authorityLevel: 'PRESIDENT',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(recordDecisionMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/cases/:id/escalate', () => {
  const url = `/api/v1/cases/${caseId}/escalate`;

  it('requires an escalation reason', async () => {
    const res = await request(app).post(url).set('Cookie', cookieFor(departmentUserId)).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(escalateMock).not.toHaveBeenCalled();
  });

  it('escalates from Department using only the server-derived target', async () => {
    escalateMock.mockResolvedValue({
      case: { id: caseId },
      escalation: { id: 'escalation-1', toLevel: AuthorityLevel.COLLEGE },
    });

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: '  Needs College review.  ' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Case escalated to College successfully');
    expect(escalateMock).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
      'Needs College review.',
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.COLLEGE_REVIEW,
      toLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      message: 'Case escalated to Academic Vice President successfully',
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.AVP_REVIEW,
      toLevel: AuthorityLevel.PRESIDENT,
      message: 'Case escalated to President successfully',
    },
  ])(
    'escalates from $label only to the next authority in the hierarchy',
    async ({ user, stage, status, toLevel, message }) => {
      findByIdMock.mockResolvedValue(user);
      setCase(stage, status);
      escalateMock.mockResolvedValue({
        case: { id: caseId },
        escalation: { id: 'escalation-1', toLevel },
      });

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ reason: '  Needs further review.  ' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(message);
      expect(escalateMock).toHaveBeenCalledWith(
        { id: user.id, role: user.role.name, departmentId: null },
        caseId,
        'Needs further review.',
      );
    },
  );

  it('rejects President escalation beyond the final university-level stage', async () => {
    findByIdMock.mockResolvedValue(activePresidentUser);
    setCase(CaseStage.PRESIDENT, CaseStatus.PRESIDENT_REVIEW);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(presidentUserId))
      .send({ reason: 'No higher internal authority exists.' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(escalateMock).not.toHaveBeenCalled();
  });

  it('rejects roles without escalation authority', async () => {
    for (const user of nonAuthorityUsers) {
      findByIdMock.mockResolvedValue(user);

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ reason: 'Needs review.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(escalateMock).not.toHaveBeenCalled();
  });

  it('rejects escalation by an upper authority on a case outside its stage', async () => {
    const crossStageCases = [
      {
        user: activeCollegeUser,
        stage: CaseStage.DEPARTMENT,
        status: CaseStatus.DEPARTMENT_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.PRESIDENT,
        status: CaseStatus.PRESIDENT_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      findByIdMock.mockResolvedValue(entry.user);
      setCase(entry.stage, entry.status);

      const res = await request(app)
        .post(url)
        .set('Cookie', cookieFor(entry.user.id))
        .send({ reason: 'Out-of-stage escalation.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(escalateMock).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied escalation target', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: 'Needs College review.', toLevel: 'PRESIDENT' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(escalateMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/cases/:id/close', () => {
  const url = `/api/v1/cases/${caseId}/close`;

  it('closes a case after a resolved Department decision', async () => {
    closeMock.mockResolvedValue({ case: { id: caseId }, decisionId: 'decision-1' });

    const res = await request(app).post(url).set('Cookie', cookieFor(departmentUserId));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Case closed successfully',
      data: { case: { id: caseId }, decisionId: 'decision-1' },
    });
    expect(closeMock).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.COLLEGE_REVIEW,
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.AVP_REVIEW,
    },
    {
      label: 'President',
      user: activePresidentUser,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.PRESIDENT_REVIEW,
    },
  ])('closes a case after a resolved $label decision', async ({ user, stage, status }) => {
    findByIdMock.mockResolvedValue(user);
    setCase(stage, status);
    closeMock.mockResolvedValue({ case: { id: caseId }, decisionId: 'decision-1' });

    const res = await request(app).post(url).set('Cookie', cookieFor(user.id));

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Case closed successfully');
    expect(closeMock).toHaveBeenCalledWith(
      { id: user.id, role: user.role.name, departmentId: null },
      caseId,
    );
  });

  it('rejects roles without closure authority', async () => {
    for (const user of nonAuthorityUsers) {
      findByIdMock.mockResolvedValue(user);

      const res = await request(app).post(url).set('Cookie', cookieFor(user.id));

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(closeMock).not.toHaveBeenCalled();
  });

  it('rejects closure by an upper authority on a case outside its stage', async () => {
    const crossStageCases = [
      {
        user: activeCollegeUser,
        stage: CaseStage.DEPARTMENT,
        status: CaseStatus.DEPARTMENT_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
      {
        user: activePresidentUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      findByIdMock.mockResolvedValue(entry.user);
      setCase(entry.stage, entry.status);

      const res = await request(app).post(url).set('Cookie', cookieFor(entry.user.id));

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(closeMock).not.toHaveBeenCalled();
  });
});
