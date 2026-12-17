import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AccountStatus, CaseStage, CaseStatus, DecisionOutcome, RoleName } from '@prisma/client';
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
    escalateToCollege: escalateMock,
    closeCase: closeMock,
  },
}));

let app: Express;

const caseId = 'clx1234567890abcdefghij';
const departmentId = 'dept-1';
const departmentUserId = 'department-db-user';
const JWT_SECRET = 'test-access-secret-16chars';

const activeDepartmentUser = {
  id: departmentUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId,
  role: { name: RoleName.DEPARTMENT },
};

const activeStudentUser = {
  id: 'student-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.STUDENT },
};

function cookieFor(userId: string): string[] {
  const token = jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
  return [`accessToken=${token}`];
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
  findCaseMock.mockResolvedValue({
    id: caseId,
    studentId: 'student-db-user',
    departmentId,
    currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    currentLevel: CaseStage.DEPARTMENT,
  });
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

  it('rejects a student role', async () => {
    findByIdMock.mockResolvedValue(activeStudentUser);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(activeStudentUser.id))
      .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(recordDecisionMock).not.toHaveBeenCalled();
  });

  it('rejects a case from another department', async () => {
    findCaseMock.mockResolvedValue({
      id: caseId,
      studentId: 'student-db-user',
      departmentId: 'dept-2',
      currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
      currentLevel: CaseStage.DEPARTMENT,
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

  it('escalates using only the server-derived target', async () => {
    escalateMock.mockResolvedValue({ case: { id: caseId }, escalation: { id: 'escalation-1' } });

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: '  Needs College review.  ' });

    expect(res.status).toBe(200);
    expect(escalateMock).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
      'Needs College review.',
    );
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

  it('closes a case after a resolved decision', async () => {
    closeMock.mockResolvedValue({ case: { id: caseId }, decisionId: 'decision-1' });

    const res = await request(app).post(url).set('Cookie', cookieFor(departmentUserId));

    expect(res.status).toBe(200);
    expect(closeMock).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
    );
  });
});
