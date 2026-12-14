import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AccountStatus, RoleName } from '@prisma/client';

interface MockRefRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

const mockDepartments: MockRefRow[] = [
  {
    id: 'dept-b',
    name: 'Beta Department',
    description: 'Active department B',
    isActive: true,
  },
  {
    id: 'dept-a',
    name: 'Alpha Department',
    description: 'Active department A',
    isActive: true,
  },
  {
    id: 'dept-inactive',
    name: 'Inactive Department',
    description: 'Should not be returned',
    isActive: false,
  },
];

const mockCategories: MockRefRow[] = [
  {
    id: 'cat-other',
    name: 'Other',
    description: 'Any grievance that does not fit the listed categories.',
    isActive: true,
  },
  {
    id: 'cat-academic',
    name: 'Academic-related',
    description: 'Unfair grading, examination issues, and teaching problems.',
    isActive: true,
  },
  {
    id: 'cat-inactive',
    name: 'Retired Category',
    description: 'Should not be returned',
    isActive: false,
  },
];

const mockActiveStudent = {
  id: 'student-1',
  studentIdNumber: '1601522',
  fullName: 'Test Student',
  email: 'student@example.invalid',
  passwordHash: 'hashed',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: 'dept-a',
  createdAt: new Date(),
  role: { name: RoleName.STUDENT },
};

function applySelect<T extends Record<string, unknown>>(
  row: T,
  select?: Record<string, boolean>,
): Record<string, unknown> {
  if (!select) return row;
  const result: Record<string, unknown> = {};
  for (const [key, include] of Object.entries(select)) {
    if (include) {
      result[key] = row[key];
    }
  }
  return result;
}

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => {
        if (where.id === mockActiveStudent.id) {
          return mockActiveStudent;
        }
        return null;
      }),
    },
    department: {
      findMany: vi.fn(
        async ({
          where,
          select,
          orderBy,
        }: {
          where?: { isActive?: boolean };
          select?: Record<string, boolean>;
          orderBy?: { name?: 'asc' | 'desc' };
        }) => {
          let rows = mockDepartments.filter((d) =>
            where?.isActive === undefined ? true : d.isActive === where.isActive,
          );
          if (orderBy?.name === 'asc') {
            rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
          }
          return rows.map((r) => applySelect(r as unknown as Record<string, unknown>, select));
        },
      ),
    },
    grievanceCategory: {
      findMany: vi.fn(
        async ({
          where,
          select,
          orderBy,
        }: {
          where?: { isActive?: boolean };
          select?: Record<string, boolean>;
          orderBy?: { name?: 'asc' | 'desc' };
        }) => {
          let rows = mockCategories.filter((c) =>
            where?.isActive === undefined ? true : c.isActive === where.isActive,
          );
          if (orderBy?.name === 'asc') {
            rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
          }
          return rows.map((r) => applySelect(r as unknown as Record<string, unknown>, select));
        },
      ),
    },
  },
}));

vi.mock('../../src/utils/jwt', () => ({
  verifyAccessToken: vi.fn((token: string) => {
    if (token === 'valid-student-token') {
      return { sub: mockActiveStudent.id, role: RoleName.STUDENT, type: 'access' };
    }
    throw new Error('Invalid access token');
  }),
}));

let testApp: Express;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

  const referenceRouter = (await import('../../src/routes/reference.routes')).default;
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(cookieParser());
  testApp.use('/api/v1', referenceRouter);
  testApp.use(errorHandler);
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Reference Data Endpoints (Issue 07 - Phase 2.3)', () => {
  describe('GET /api/v1/departments', () => {
    it('succeeds publicly without an authentication cookie and returns active departments only', async () => {
      const res = await request(testApp).get('/api/v1/departments');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: [
          {
            id: 'dept-a',
            name: 'Alpha Department',
            description: 'Active department A',
          },
          {
            id: 'dept-b',
            name: 'Beta Department',
            description: 'Active department B',
          },
        ],
      });
      expect(res.body.data.some((d: { id: string }) => d.id === 'dept-inactive')).toBe(false);
      expect(res.body.data[0]).not.toHaveProperty('isActive');
    });
  });

  describe('GET /api/v1/categories', () => {
    it('returns 401 UNAUTHORIZED when authentication cookie is missing', async () => {
      const res = await request(testApp).get('/api/v1/categories');

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication token is missing',
          details: [],
        },
      });
    });

    it('returns 401 INVALID_TOKEN when authentication cookie is invalid', async () => {
      const res = await request(testApp)
        .get('/api/v1/categories')
        .set('Cookie', ['accessToken=invalid-token']);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Authentication token is invalid or expired',
          details: [],
        },
      });
    });

    it('succeeds when authenticated and returns active categories only', async () => {
      const res = await request(testApp)
        .get('/api/v1/categories')
        .set('Cookie', ['accessToken=valid-student-token']);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: [
          {
            id: 'cat-academic',
            name: 'Academic-related',
            description: 'Unfair grading, examination issues, and teaching problems.',
          },
          {
            id: 'cat-other',
            name: 'Other',
            description: 'Any grievance that does not fit the listed categories.',
          },
        ],
      });
      expect(res.body.data.some((c: { id: string }) => c.id === 'cat-inactive')).toBe(false);
      expect(res.body.data[0]).not.toHaveProperty('isActive');
    });
  });
});
