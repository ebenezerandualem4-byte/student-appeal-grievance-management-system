import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AccountStatus, CaseStatus, RoleName } from '@prisma/client';
import type { Express } from 'express';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  getSummary: vi.fn(),
  listCases: vi.fn(),
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: mocks.findById },
}));

vi.mock('../../src/services/case-report.service', () => ({
  caseReportService: {
    getSummary: mocks.getSummary,
    listCases: mocks.listCases,
  },
}));

let app: Express;
const JWT_SECRET = 'test-access-secret-18chars';
const departmentUser = {
  id: 'department-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: 'dept-1',
  role: { name: RoleName.DEPARTMENT },
};

function cookieFor(userId = departmentUser.id): string[] {
  return [
    `accessToken=${jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' })}`,
  ];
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
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-18chars';

  app = (await import('../../src/app')).default;
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findById.mockImplementation(async (id: string) => ({
    ...departmentUser,
    id,
  }));
  mocks.getSummary.mockResolvedValue({
    submittedCases: 1,
    pendingCases: 2,
    resolvedCases: 3,
    escalatedCases: 4,
    totalCases: 10,
  });
  mocks.listCases.mockResolvedValue({
    items: [],
    meta: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

describe('GET /api/v1/reports', () => {
  it('requires authentication and REPORT_VIEW permission', async () => {
    const unauthenticated = await request(app).get('/api/v1/reports/summary');
    expect(unauthenticated.status).toBe(401);
    expect(mocks.getSummary).not.toHaveBeenCalled();

    mocks.findById.mockResolvedValueOnce({
      ...departmentUser,
      role: { name: RoleName.STUDENT },
    });
    const student = await request(app)
      .get('/api/v1/reports/summary')
      .set('Cookie', cookieFor('student-user'));

    expect(student.status).toBe(403);
    expect(mocks.getSummary).not.toHaveBeenCalled();
  });

  it('returns summary statistics to a permitted authority role', async () => {
    const response = await request(app)
      .get('/api/v1/reports/summary')
      .set('Cookie', cookieFor());

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      submittedCases: 1,
      pendingCases: 2,
      resolvedCases: 3,
      escalatedCases: 4,
      totalCases: 10,
    });
    expect(mocks.getSummary).toHaveBeenCalledWith({
      id: departmentUser.id,
      role: RoleName.DEPARTMENT,
      departmentId: 'dept-1',
    });
  });

  it('validates filters and passes the parsed query to the report service', async () => {
    const invalid = await request(app)
      .get('/api/v1/reports/cases?startDate=2026-02-30&page=0')
      .set('Cookie', cookieFor());
    expect(invalid.status).toBe(400);
    expect(mocks.listCases).not.toHaveBeenCalled();

    const valid = await request(app)
      .get(
        '/api/v1/reports/cases?startDate=2026-03-01&endDate=2026-03-31&status=SUBMITTED&page=2&limit=5',
      )
      .set('Cookie', cookieFor());

    expect(valid.status).toBe(200);
    expect(mocks.listCases).toHaveBeenCalledWith(
      {
        id: departmentUser.id,
        role: RoleName.DEPARTMENT,
        departmentId: 'dept-1',
      },
      {
        startDate: '2026-03-01',
        endDate: '2026-03-31',
        status: CaseStatus.SUBMITTED,
        page: 2,
        limit: 5,
      },
    );
  });

  it('sanitizes unexpected summary and case-list report service errors', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; REPORT_KEY=private-token';

    mocks.getSummary.mockRejectedValueOnce(new Error(internalError));
    const summaryResponse = await request(app)
      .get('/api/v1/reports/summary')
      .set('Cookie', cookieFor());
    expectSanitizedInternalServerError(summaryResponse, internalError);

    mocks.listCases.mockRejectedValueOnce(new Error(internalError));
    const casesResponse = await request(app)
      .get('/api/v1/reports/cases')
      .set('Cookie', cookieFor());
    expectSanitizedInternalServerError(casesResponse, internalError);
  });
});
