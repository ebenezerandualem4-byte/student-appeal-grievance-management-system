import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AccountStatus, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import type { Express } from 'express';

const { findByIdMock, listCasesMock, getCaseDetailMock, listCaseHistoryMock } = vi.hoisted(() => ({
  findByIdMock: vi.fn(),
  listCasesMock: vi.fn(),
  getCaseDetailMock: vi.fn(),
  listCaseHistoryMock: vi.fn(),
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: findByIdMock },
}));

vi.mock('../../src/services/case.service', () => ({
  listCases: listCasesMock,
  getCaseDetail: getCaseDetailMock,
}));

vi.mock('../../src/services/case-history.service', () => ({
  listCaseHistory: listCaseHistoryMock,
}));

import { ApiError } from '../../src/utils/apiError';

let app: Express;

const iacUserId = 'iac-db-user';
const JWT_SECRET = 'test-access-secret-16chars';

const activeIacUser = {
  id: iacUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
};

function accessTokenFor(userId: string, role: RoleName): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, JWT_SECRET, {
    expiresIn: '15m',
  });
}

function cookieFor(userId: string, role: RoleName = RoleName.INITIAL_APPEAL_COMMITTEE): string[] {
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
  listCasesMock.mockResolvedValue({
    items: [],
    meta: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
  getCaseDetailMock.mockResolvedValue({ id: 'case-1' });
  listCaseHistoryMock.mockResolvedValue({
    events: [],
    pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

describe('GET /api/v1/cases', () => {
  it('returns 200 for an authenticated IAC user and passes the scoped query', async () => {
    listCasesMock.mockResolvedValue({
      items: [
        {
          id: 'case-1',
          caseNumber: 'SAGMS-2026-0001',
          title: 'Unfair final exam grading',
          currentStatus: CaseStatus.SUBMITTED,
          currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
          submissionDate: '2026-12-13T00:00:00.000Z',
          closedAt: null,
          department: { id: 'dept-1', name: 'Software Engineering' },
          category: { id: 'cat-1', name: 'Academic-related' },
          student: { id: 'student-1', fullName: 'Student One' },
        },
      ],
      meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    });

    const res = await request(app).get('/api/v1/cases').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
    });
    expect(res.body.data).toHaveLength(1);
    expect(listCasesMock).toHaveBeenCalledWith(
      {
        id: iacUserId,
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
        departmentId: null,
      },
      { page: 1, limit: 10 },
    );
  });

  it('coerces page, limit, and status from the query string', async () => {
    await request(app)
      .get('/api/v1/cases?page=2&limit=5&status=UNDER_INVESTIGATION')
      .set('Cookie', cookieFor(iacUserId));

    expect(listCasesMock).toHaveBeenCalledWith(expect.objectContaining({ id: iacUserId }), {
      page: 2,
      limit: 5,
      status: CaseStatus.UNDER_INVESTIGATION,
    });
  });

  it('returns 401 when the accessToken cookie is missing', async () => {
    const res = await request(app).get('/api/v1/cases');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(listCasesMock).not.toHaveBeenCalled();
  });

  it('returns 400 when limit is out of range', async () => {
    const res = await request(app).get('/api/v1/cases?limit=0').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(listCasesMock).not.toHaveBeenCalled();
  });

  it('returns 400 when status is unknown', async () => {
    const res = await request(app)
      .get('/api/v1/cases?status=NOT_A_STATUS')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(listCasesMock).not.toHaveBeenCalled();
  });

  it('propagates a 403 from the service', async () => {
    listCasesMock.mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to list cases.'),
    );

    const res = await request(app).get('/api/v1/cases').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('GET /api/v1/cases/:id', () => {
  it('returns 200 with the scoped case detail', async () => {
    getCaseDetailMock.mockResolvedValue({
      id: 'case-1',
      caseNumber: 'SAGMS-2026-0001',
      investigationReports: [],
    });

    const res = await request(app).get('/api/v1/cases/case-1').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        id: 'case-1',
        caseNumber: 'SAGMS-2026-0001',
        investigationReports: [],
      },
    });
    expect(getCaseDetailMock).toHaveBeenCalledWith(
      {
        id: iacUserId,
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
        departmentId: null,
      },
      'case-1',
    );
  });

  it('returns 401 when the accessToken cookie is missing', async () => {
    const res = await request(app).get('/api/v1/cases/case-1');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(getCaseDetailMock).not.toHaveBeenCalled();
  });

  it('propagates a 403 from the service', async () => {
    getCaseDetailMock.mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.'),
    );

    const res = await request(app).get('/api/v1/cases/case-1').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('propagates a 404 from the service', async () => {
    getCaseDetailMock.mockRejectedValue(new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.'));

    const res = await request(app).get('/api/v1/cases/case-1').set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('CASE_NOT_FOUND');
  });

  it('rejects malformed tracking IDs before calling the detail service', async () => {
    const res = await request(app)
      .get('/api/v1/cases/bad%20id')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })]),
    );
    expect(getCaseDetailMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/cases/:id/history', () => {
  it('returns chronological history for an authenticated case reader', async () => {
    listCaseHistoryMock.mockResolvedValue({
      events: [{
        id: 'history-1',
        caseId: 'case-1',
        actor: { id: iacUserId, name: 'IAC Member' },
        eventType: 'CASE_SUBMITTED',
        activityDescription: 'CASE_SUBMITTED: Case submitted by student.',
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
        activityDate: '2026-12-18T08:00:00.000Z',
      }],
      pagination: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    });

    const res = await request(app)
      .get('/api/v1/cases/case-1/history?page=1&limit=10')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({
      eventType: 'CASE_SUBMITTED',
      actor: { id: iacUserId, name: 'IAC Member' },
      previousStatus: null,
      newStatus: CaseStatus.SUBMITTED,
    });
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
    });
    expect(listCaseHistoryMock).toHaveBeenCalledWith(
      { id: iacUserId, role: RoleName.INITIAL_APPEAL_COMMITTEE, departmentId: null },
      'case-1',
      1,
      10,
    );
  });

  it('requires authentication and rejects invalid pagination', async () => {
    const unauthenticated = await request(app).get('/api/v1/cases/case-1/history');
    expect(unauthenticated.status).toBe(401);
    expect(listCaseHistoryMock).not.toHaveBeenCalled();

    const invalid = await request(app)
      .get('/api/v1/cases/case-1/history?page=0')
      .set('Cookie', cookieFor(iacUserId));
    expect(invalid.status).toBe(400);
    expect(listCaseHistoryMock).not.toHaveBeenCalled();
  });

  it('rejects malformed history IDs before calling the history service', async () => {
    const res = await request(app)
      .get('/api/v1/cases/bad%20id/history')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })]),
    );
    expect(listCaseHistoryMock).not.toHaveBeenCalled();
  });

  it('returns CASE_NOT_FOUND when the history service cannot find the tracked case', async () => {
    listCaseHistoryMock.mockRejectedValue(
      new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.'),
    );

    const res = await request(app)
      .get('/api/v1/cases/missing-case/history')
      .set('Cookie', cookieFor(iacUserId));

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'CASE_NOT_FOUND', message: 'Case not found.' },
    });
  });

  it('forwards student ownership denials for both case detail and history routes', async () => {
    const student = {
      id: 'student-reader',
      accountStatus: AccountStatus.ACTIVE,
      departmentId: null,
      role: { name: RoleName.STUDENT },
    };
    const studentCookie = cookieFor(student.id, RoleName.STUDENT);
    findByIdMock.mockResolvedValue(student);
    getCaseDetailMock.mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.'),
    );

    const detail = await request(app)
      .get('/api/v1/cases/case-1')
      .set('Cookie', studentCookie);
    expect(detail.status).toBe(403);
    expect(detail.body.error.code).toBe('FORBIDDEN');
    expect(detail.body.data).toBeUndefined();
    expect(getCaseDetailMock).toHaveBeenCalledWith(
      { id: student.id, role: RoleName.STUDENT, departmentId: null },
      'case-1',
    );

    listCaseHistoryMock.mockRejectedValue(
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.'),
    );
    const history = await request(app)
      .get('/api/v1/cases/case-1/history')
      .set('Cookie', studentCookie);
    expect(history.status).toBe(403);
    expect(history.body.error.code).toBe('FORBIDDEN');
    expect(history.body.data).toBeUndefined();
    expect(listCaseHistoryMock).toHaveBeenCalledWith(
      { id: student.id, role: RoleName.STUDENT, departmentId: null },
      'case-1',
      1,
      10,
    );
  });

  it('sanitizes unexpected errors from tracking services', async () => {
    const privateError = 'database connection string must not be returned';
    listCasesMock.mockRejectedValue(new Error(privateError));
    const list = await request(app).get('/api/v1/cases').set('Cookie', cookieFor(iacUserId));
    expect(list.status).toBe(500);
    expect(list.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: [],
      },
    });
    expect(JSON.stringify(list.body)).not.toContain(privateError);

    getCaseDetailMock.mockRejectedValue(new Error(privateError));
    const detail = await request(app)
      .get('/api/v1/cases/case-1')
      .set('Cookie', cookieFor(iacUserId));
    expect(detail.status).toBe(500);
    expect(detail.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(detail.body)).not.toContain(privateError);

    listCaseHistoryMock.mockRejectedValue(new Error(privateError));
    const history = await request(app)
      .get('/api/v1/cases/case-1/history')
      .set('Cookie', cookieFor(iacUserId));
    expect(history.status).toBe(500);
    expect(history.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(history.body)).not.toContain(privateError);
  });

  it('does not expose history mutation endpoints to ordinary users', async () => {
    const patch = await request(app)
      .patch('/api/v1/cases/case-1/history')
      .set('Cookie', cookieFor(iacUserId));
    const remove = await request(app)
      .delete('/api/v1/cases/case-1/history')
      .set('Cookie', cookieFor(iacUserId));

    expect(patch.status).toBe(404);
    expect(remove.status).toBe(404);
    expect(listCaseHistoryMock).not.toHaveBeenCalled();
  });
});
