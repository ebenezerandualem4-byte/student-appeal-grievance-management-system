import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AccountStatus, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import type { Express } from 'express';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const { findByIdMock, createReportMock, forwardToDepartmentMock, listInvestigationReportsMock } =
  vi.hoisted(() => ({
    findByIdMock: vi.fn(),
    createReportMock: vi.fn(),
    forwardToDepartmentMock: vi.fn(),
    listInvestigationReportsMock: vi.fn(),
  }));

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: findByIdMock },
}));

vi.mock('../../src/services/iac-investigation.service', () => ({
  createReport: createReportMock,
  forwardToDepartment: forwardToDepartmentMock,
  listInvestigationReports: listInvestigationReportsMock,
}));

import { ApiError } from '../../src/utils/apiError';

let app: Express;

const caseId = 'clx1234567890abcdefghij';
const iacUserId = 'iac-db-user';
const JWT_SECRET = 'test-access-secret-16chars';

const activeIacUser = {
  id: iacUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
};

const activeStudentUser = {
  id: 'student-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.STUDENT },
};

const activeDepartmentUser = {
  id: 'department-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: 'dept-1',
  role: { name: RoleName.DEPARTMENT },
};

const inactiveIacUser = {
  ...activeIacUser,
  accountStatus: AccountStatus.INACTIVE,
};

function accessTokenFor(
  userId: string,
  role: RoleName = RoleName.INITIAL_APPEAL_COMMITTEE,
): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, JWT_SECRET, {
    expiresIn: '15m',
  });
}

function cookieFor(userId: string, role?: RoleName): string[] {
  return [`accessToken=${accessTokenFor(userId, role)}`];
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
  findByIdMock.mockResolvedValue(activeIacUser);
});

describe('POST /api/v1/cases/:id/investigation-reports', () => {
  const url = `/api/v1/cases/${caseId}/investigation-reports`;
  const body = { summary: 'Summary', findings: 'Findings' };

  it('returns 201 with the DB-derived actor and validated input', async () => {
    const report = {
      id: 'report-1',
      caseId,
      preparedById: iacUserId,
      summary: 'Summary',
      findings: 'Findings',
    };
    createReportMock.mockResolvedValue(report);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(iacUserId))
      .send({ summary: '  Summary  ', findings: 'Findings' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      message: 'Investigation report recorded successfully',
      data: report,
    });
    expect(createReportMock).toHaveBeenCalledWith(
      {
        id: iacUserId,
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
        departmentId: null,
      },
      caseId,
      { summary: 'Summary', findings: 'Findings' },
    );
  });

  it('rejects unexpected investigation-report body fields before creating a report', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(iacUserId))
      .send({ ...body, actorId: 'forged-actor' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'actorId' })]),
    );
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('uses the database role, not the JWT role claim, for authorization', async () => {
    findByIdMock.mockResolvedValue(activeStudentUser);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(iacUserId, RoleName.INITIAL_APPEAL_COMMITTEE))
      .send(body);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('ignores role headers — the cookie is the only identity source', async () => {
    findByIdMock.mockResolvedValue(activeStudentUser);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor('student-db-user', RoleName.STUDENT))
      .set('x-user-role', 'INITIAL_APPEAL_COMMITTEE')
      .set('x-dev-role', 'INITIAL_APPEAL_COMMITTEE')
      .send(body);

    expect(res.status).toBe(403);
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the accessToken cookie is missing', async () => {
    const res = await request(app).post(url).send(body);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the accessToken cookie is invalid', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', ['accessToken=not-a-real-jwt'])
      .send(body);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the database account is not ACTIVE', async () => {
    findByIdMock.mockResolvedValue(inactiveIacUser);

    const res = await request(app).post(url).set('Cookie', cookieFor(iacUserId)).send(body);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the authenticated user no longer exists', async () => {
    findByIdMock.mockResolvedValue(null);

    const res = await request(app).post(url).set('Cookie', cookieFor(iacUserId)).send(body);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 400 when the case id is not a cuid', async () => {
    const res = await request(app)
      .post('/api/v1/cases/not-a-cuid/investigation-reports')
      .set('Cookie', cookieFor(iacUserId))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual({
      field: 'id',
      message: expect.any(String),
    });
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('returns 400 when findings are missing', async () => {
    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor(iacUserId))
      .send({ summary: 'Summary' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual({
      field: 'findings',
      message: expect.any(String),
    });
    expect(createReportMock).not.toHaveBeenCalled();
  });

  it('propagates a 409 from the service', async () => {
    createReportMock.mockRejectedValue(
      new ApiError(409, 'INVALID_STATE_TRANSITION', 'This case is no longer assigned to the IAC.'),
    );

    const res = await request(app).post(url).set('Cookie', cookieFor(iacUserId)).send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('sanitizes unexpected investigation-report service errors', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; API_KEY=private-token';
    createReportMock.mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).post(url).set('Cookie', cookieFor(iacUserId)).send(body);

    expectSanitizedInternalServerError(response, internalError);
  });
});

describe('POST /api/v1/cases/:id/forward-to-department', () => {
  const url = `/api/v1/cases/${caseId}/forward-to-department`;

  const forwarded = {
    case: {
      id: caseId,
      caseNumber: 'SAGMS-2026-0001',
      currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
      currentLevel: CaseStage.DEPARTMENT,
    },
    departmentName: 'Computer Science',
    reportCount: 1,
  };

  it('returns 200 and forwards without a request body', async () => {
    forwardToDepartmentMock.mockResolvedValue(forwarded);

    const res = await request(app).post(url).set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Case forwarded to department successfully',
      data: forwarded,
    });
    expect(forwardToDepartmentMock).toHaveBeenCalledWith(
      {
        id: iacUserId,
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
        departmentId: null,
      },
      caseId,
    );
  });

  it('returns 403 when the database user has the wrong role', async () => {
    findByIdMock.mockResolvedValue(activeStudentUser);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookieFor('student-db-user', RoleName.STUDENT));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(forwardToDepartmentMock).not.toHaveBeenCalled();
  });

  it('propagates a 409 from the service', async () => {
    forwardToDepartmentMock.mockRejectedValue(
      new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        'At least one investigation report is required before forwarding the case.',
      ),
    );

    const res = await request(app).post(url).set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('sanitizes unexpected forwarding service errors', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; API_KEY=private-token';
    forwardToDepartmentMock.mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).post(url).set('Cookie', cookieFor(iacUserId));

    expectSanitizedInternalServerError(response, internalError);
  });
});

describe('GET /api/v1/cases/:id/investigation-reports', () => {
  const url = `/api/v1/cases/${caseId}/investigation-reports`;

  const reports = [
    {
      id: 'report-1',
      caseId,
      preparedById: iacUserId,
      summary: 'Summary',
      findings: 'Findings',
      reportDate: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('returns 200 with the reports for the IAC', async () => {
    listInvestigationReportsMock.mockResolvedValue(reports);

    const res = await request(app).get(url).set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Investigation reports retrieved successfully',
      data: reports,
    });
    expect(listInvestigationReportsMock).toHaveBeenCalledWith(
      {
        id: iacUserId,
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
        departmentId: null,
      },
      caseId,
    );
  });

  it('returns 200 for a department user', async () => {
    findByIdMock.mockResolvedValue(activeDepartmentUser);
    listInvestigationReportsMock.mockResolvedValue(reports);

    const res = await request(app)
      .get(url)
      .set('Cookie', cookieFor('department-db-user', RoleName.DEPARTMENT));

    expect(res.status).toBe(200);
    expect(listInvestigationReportsMock).toHaveBeenCalledWith(
      {
        id: 'department-db-user',
        role: RoleName.DEPARTMENT,
        departmentId: 'dept-1',
      },
      caseId,
    );
  });

  it('returns 403 for a student without calling the service', async () => {
    findByIdMock.mockResolvedValue(activeStudentUser);

    const res = await request(app)
      .get(url)
      .set('Cookie', cookieFor('student-db-user', RoleName.STUDENT));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(listInvestigationReportsMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the accessToken cookie is missing', async () => {
    const res = await request(app).get(url);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(listInvestigationReportsMock).not.toHaveBeenCalled();
  });

  it('returns 400 when the case id is not a cuid', async () => {
    const res = await request(app)
      .get('/api/v1/cases/not-a-cuid/investigation-reports')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(listInvestigationReportsMock).not.toHaveBeenCalled();
  });

  it('propagates a 403 from the service', async () => {
    listInvestigationReportsMock.mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.'),
    );

    const res = await request(app).get(url).set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('sanitizes unexpected investigation-report listing errors', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; API_KEY=private-token';
    listInvestigationReportsMock.mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).get(url).set('Cookie', cookieFor(iacUserId));

    expectSanitizedInternalServerError(response, internalError);
  });
});
