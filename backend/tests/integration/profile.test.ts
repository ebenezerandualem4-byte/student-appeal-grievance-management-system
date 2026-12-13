import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AccountStatus, RoleName } from '@prisma/client';

interface MockDbUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  passwordHash: string;
  accountStatus: AccountStatus;
  roleId: string;
  departmentId: string | null;
  createdAt: Date;
  role: { name: RoleName };
  department: { id: string; name: string } | null;
}

interface MockDepartment {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

const mockDepartments: Record<string, MockDepartment> = {
  'dept-1': {
    id: 'dept-1',
    name: 'Test Department',
    description: 'Active department 1',
    isActive: true,
  },
  'dept-2': {
    id: 'dept-2',
    name: 'Second Department',
    description: 'Active department 2',
    isActive: true,
  },
  'dept-inactive': {
    id: 'dept-inactive',
    name: 'Archived Department',
    description: 'Inactive department',
    isActive: false,
  },
};

function createInitialUsers(): Record<string, MockDbUser> {
  return {
    'student-1': {
      id: 'student-1',
      studentIdNumber: 'TEST-1001',
      fullName: 'Test Student',
      email: 'student@example.invalid',
      passwordHash: '$2b$12$secret-hash-must-never-leak',
      accountStatus: AccountStatus.ACTIVE,
      roleId: 'role-student',
      departmentId: 'dept-1',
      createdAt: new Date('2026-12-13T00:00:00.000Z'),
      role: { name: RoleName.STUDENT },
      department: { id: 'dept-1', name: 'Test Department' },
    },
    'student-other': {
      id: 'student-other',
      studentIdNumber: 'TEST-1002',
      fullName: 'Other Student',
      email: 'other@example.invalid',
      passwordHash: '$2b$12$other-secret-hash',
      accountStatus: AccountStatus.ACTIVE,
      roleId: 'role-student',
      departmentId: 'dept-1',
      createdAt: new Date('2026-12-13T00:00:00.000Z'),
      role: { name: RoleName.STUDENT },
      department: { id: 'dept-1', name: 'Test Department' },
    },
    'staff-dept': {
      id: 'staff-dept',
      studentIdNumber: null,
      fullName: 'Department Reviewer',
      email: 'dept@example.invalid',
      passwordHash: '$2b$12$staff-secret-hash',
      accountStatus: AccountStatus.ACTIVE,
      roleId: 'role-department',
      departmentId: 'dept-1',
      createdAt: new Date('2026-12-13T00:00:00.000Z'),
      role: { name: RoleName.DEPARTMENT },
      department: { id: 'dept-1', name: 'Test Department' },
    },
  };
}

let mockUsers: Record<string, MockDbUser> = createInitialUsers();

function pickSelect<T extends Record<string, unknown>>(
  row: T,
  select?: Record<string, unknown>,
): Record<string, unknown> {
  if (!select) return row;
  const picked: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(select)) {
    if (spec === true) {
      picked[key] = row[key];
    } else if (spec && typeof spec === 'object' && 'select' in spec) {
      const nested = row[key] as Record<string, unknown> | null;
      if (nested === null) {
        picked[key] = null;
      } else {
        const nestedSelect = (spec as { select: Record<string, boolean> }).select;
        const nestedOut: Record<string, unknown> = {};
        for (const [nk, nInc] of Object.entries(nestedSelect)) {
          if (nInc) nestedOut[nk] = nested[nk];
        }
        picked[key] = nestedOut;
      }
    }
  }
  return picked;
}

const mockUserFindUnique = vi.fn(
  async ({ where, select }: { where: { id?: string }; select?: Record<string, unknown> }) => {
    const found = where.id ? (mockUsers[where.id] ?? null) : null;
    return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
  },
);

const mockUserUpdate = vi.fn(
  async ({
    where,
    data,
    select,
  }: {
    where: { id: string };
    data: { fullName?: string; departmentId?: string };
    select?: Record<string, unknown>;
  }) => {
    const existing = mockUsers[where.id];
    if (!existing) {
      throw new Error('User not found');
    }
    const nextDeptId = data.departmentId !== undefined ? data.departmentId : existing.departmentId;
    const nextDept = nextDeptId ? mockDepartments[nextDeptId] : null;
    const updated: MockDbUser = {
      ...existing,
      ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
      ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
      department: nextDept ? { id: nextDept.id, name: nextDept.name } : null,
    };
    mockUsers[where.id] = updated;
    return pickSelect(updated as unknown as Record<string, unknown>, select);
  },
);

const mockDepartmentFindUnique = vi.fn(
  async ({ where, select }: { where: { id: string }; select?: Record<string, unknown> }) => {
    const found = mockDepartments[where.id] ?? null;
    return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
  },
);

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate,
    },
    department: {
      findUnique: mockDepartmentFindUnique,
    },
  },
}));

vi.mock('../../src/utils/jwt', () => ({
  verifyAccessToken: vi.fn((token: string) => {
    if (token === 'valid-student-token') {
      return { sub: 'student-1', role: RoleName.STUDENT, type: 'access' };
    }
    if (token === 'valid-dept-token') {
      return { sub: 'staff-dept', role: RoleName.DEPARTMENT, type: 'access' };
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

  const userRouter = (await import('../../src/routes/user.routes')).default;
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/v1/users', userRouter);
  testApp.use(errorHandler);
});

beforeEach(() => {
  mockUsers = createInitialUsers();
  vi.clearAllMocks();
});

describe('GET /api/v1/users/profile (Issue 07 - Phase 2.5)', () => {
  it('allows an authenticated student to retrieve their own profile without passwordHash or roleId', async () => {
    const res = await request(testApp)
      .get('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token']);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        id: 'student-1',
        studentIdNumber: 'TEST-1001',
        fullName: 'Test Student',
        email: 'student@example.invalid',
        role: RoleName.STUDENT,
        departmentId: 'dept-1',
        department: {
          id: 'dept-1',
          name: 'Test Department',
        },
        accountStatus: AccountStatus.ACTIVE,
        createdAt: '2026-12-13T00:00:00.000Z',
      },
    });
    expect(res.body.data).not.toHaveProperty('passwordHash');
    expect(res.body.data).not.toHaveProperty('roleId');
  });

  it('ignores client-supplied user IDs in query params and always queries authenticated req.user.id', async () => {
    const res = await request(testApp)
      .get('/api/v1/users/profile?id=student-other&userId=student-other')
      .set('Cookie', ['accessToken=valid-student-token']);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('student-1');
    expect(mockUserFindUnique).toHaveBeenCalledTimes(2);
    for (const call of mockUserFindUnique.mock.calls) {
      expect(call[0].where).toEqual({ id: 'student-1' });
    }
  });

  it('returns 401 UNAUTHORIZED when authentication cookie is missing', async () => {
    const res = await request(testApp).get('/api/v1/users/profile');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 INVALID_TOKEN when authentication cookie is invalid', async () => {
    const res = await request(testApp)
      .get('/api/v1/users/profile')
      .set('Cookie', ['accessToken=invalid-token']);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 403 FORBIDDEN when an authenticated non-student requests the endpoint', async () => {
    const res = await request(testApp)
      .get('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-dept-token']);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('PATCH /api/v1/users/profile (Issue 07 - Phase 2.6)', () => {
  it('updates fullName only and returns the safe profile shape', async () => {
    const res = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({ fullName: '  Updated Student Name  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: 'student-1',
        studentIdNumber: 'TEST-1001',
        fullName: 'Updated Student Name',
        email: 'student@example.invalid',
        role: RoleName.STUDENT,
        departmentId: 'dept-1',
        department: { id: 'dept-1', name: 'Test Department' },
        accountStatus: AccountStatus.ACTIVE,
        createdAt: '2026-12-13T00:00:00.000Z',
      },
    });
    expect(mockUserUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'student-1' },
        data: { fullName: 'Updated Student Name' },
      }),
    );
    expect(res.body.data).not.toHaveProperty('passwordHash');
    expect(res.body.data).not.toHaveProperty('roleId');
  });

  it('updates departmentId only using an active department', async () => {
    const res = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({ departmentId: 'dept-2' });

    expect(res.status).toBe(200);
    expect(res.body.data.departmentId).toBe('dept-2');
    expect(res.body.data.department).toEqual({ id: 'dept-2', name: 'Second Department' });
    expect(mockUserUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'student-1' },
        data: { departmentId: 'dept-2' },
      }),
    );
  });

  it('updates both fullName and departmentId together', async () => {
    const res = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({ fullName: 'Both Updated', departmentId: 'dept-2' });

    expect(res.status).toBe(200);
    expect(res.body.data.fullName).toBe('Both Updated');
    expect(res.body.data.departmentId).toBe('dept-2');
    expect(mockUserUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'student-1' },
        data: { fullName: 'Both Updated', departmentId: 'dept-2' },
      }),
    );
  });

  it('rejects an empty body with 400 VALIDATION_ERROR without calling prisma.user.update', async () => {
    const res = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects whitespace-only, too-short, and too-long fullName values', async () => {
    for (const badName of ['   ', 'A', 'A'.repeat(101)]) {
      const res = await request(testApp)
        .patch('/api/v1/users/profile')
        .set('Cookie', ['accessToken=valid-student-token'])
        .send({ fullName: badName });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects nonexistent and inactive department IDs with 400 INVALID_DEPARTMENT', async () => {
    const missing = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({ departmentId: 'missing-dept' });

    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('INVALID_DEPARTMENT');

    const inactive = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send({ departmentId: 'dept-inactive' });

    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe('INVALID_DEPARTMENT');
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects unknown and protected fields with 400 VALIDATION_ERROR without updating', async () => {
    const protectedPayloads = [
      { fullName: 'Valid Name', id: 'student-other' },
      { fullName: 'Valid Name', role: RoleName.SYSTEM_ADMIN },
      { fullName: 'Valid Name', roleId: 'role-admin' },
      { fullName: 'Valid Name', email: 'hacked@example.invalid' },
      { fullName: 'Valid Name', accountStatus: AccountStatus.SUSPENDED },
      { fullName: 'Valid Name', studentIdNumber: '9999999' },
      { fullName: 'Valid Name', passwordHash: 'new-hash' },
      { fullName: 'Valid Name', createdAt: '2020-01-01T00:00:00.000Z' },
    ];

    for (const payload of protectedPayloads) {
      const res = await request(testApp)
        .patch('/api/v1/users/profile')
        .set('Cookie', ['accessToken=valid-student-token'])
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(mockUserUpdate).not.toHaveBeenCalled();
    expect(mockUsers['student-1']?.passwordHash).toBe('$2b$12$secret-hash-must-never-leak');
    expect(mockUsers['student-1']?.roleId).toBe('role-student');
  });

  it('returns 401 for missing/invalid auth and 403 for non-student role', async () => {
    const unauth = await request(testApp)
      .patch('/api/v1/users/profile')
      .send({ fullName: 'Valid Name' });
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHORIZED');

    const invalid = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=invalid-token'])
      .send({ fullName: 'Valid Name' });
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe('INVALID_TOKEN');

    const nonStudent = await request(testApp)
      .patch('/api/v1/users/profile')
      .set('Cookie', ['accessToken=valid-dept-token'])
      .send({ fullName: 'Valid Name' });
    expect(nonStudent.status).toBe(403);
    expect(nonStudent.body.error.code).toBe('FORBIDDEN');

    expect(mockUserUpdate).not.toHaveBeenCalled();
  });
});
