import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AccountStatus, RoleName } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

// In-memory mock store for Prisma User / Role / Department
interface MockUserRecord {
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
}

const mockUsers: MockUserRecord[] = [];
const mockDepartments = [
  { id: 'dept-se', name: 'Software Engineering', description: 'SE Department', isActive: true },
  {
    id: 'dept-inactive',
    name: 'Archived Department',
    description: 'Inactive Department',
    isActive: false,
  },
];
const mockRoles = [
  { id: 'role-student', name: RoleName.STUDENT },
  { id: 'role-admin', name: RoleName.SYSTEM_ADMIN },
];

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(
        async ({ where }: { where: { id?: string; email?: string; studentIdNumber?: string } }) => {
          if (where.email) {
            return mockUsers.find((u) => u.email === where.email) ?? null;
          }
          if (where.id) {
            return mockUsers.find((u) => u.id === where.id) ?? null;
          }
          if (where.studentIdNumber) {
            return mockUsers.find((u) => u.studentIdNumber === where.studentIdNumber) ?? null;
          }
          return null;
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            studentIdNumber: string;
            fullName: string;
            email: string;
            passwordHash: string;
            roleId: string;
            departmentId: string;
          };
        }) => {
          const role = mockRoles.find((r) => r.id === data.roleId) ?? mockRoles[0]!;
          const created: MockUserRecord = {
            id: `user-${mockUsers.length + 1}`,
            studentIdNumber: data.studentIdNumber,
            fullName: data.fullName,
            email: data.email,
            passwordHash: data.passwordHash,
            accountStatus: AccountStatus.ACTIVE,
            roleId: data.roleId,
            departmentId: data.departmentId,
            createdAt: new Date(),
            role: { name: role.name },
          };
          mockUsers.push(created);
          return created;
        },
      ),
    },
    department: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockDepartments.find((d) => d.id === where.id) ?? null;
      }),
    },
    role: {
      findUnique: vi.fn(async ({ where }: { where: { name: RoleName } }) => {
        return mockRoles.find((r) => r.name === where.name) ?? null;
      }),
    },
    $disconnect: vi.fn(),
  },
}));

let app: Express;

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

  const mod = await import('../../src/app');
  app = mod.default;
});

beforeEach(() => {
  mockUsers.length = 0;
});

function expectAuthCookiesCleared(cookies: string[]): void {
  expect(cookies).toHaveLength(2);
  for (const name of ['accessToken', 'refreshToken']) {
    const cookie = cookies.find((value) => value.startsWith(`${name}=;`));
    expect(cookie).toBeDefined();
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Expires=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  }
}

describe('Auth & Registration (Issue 04)', () => {
  const validStudent = {
    studentIdNumber: '1601522',
    fullName: 'Altaseb Chernet',
    email: 'altaseb.chernet@dbu.edu.et',
    departmentId: 'dept-se',
    password: 'StrongPassword123!',
  };

  it('registers a student, hashes password, sets HttpOnly cookies, and omits passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validStudent);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe(RoleName.STUDENT);
    expect(res.body.data.email).toBe(validStudent.email);
    expect(res.body.data.passwordHash).toBeUndefined();

    // Password stored only as hash
    expect(mockUsers[0]?.passwordHash).toBeDefined();
    expect(mockUsers[0]?.passwordHash).not.toBe(validStudent.password);
    expect(mockUsers[0]?.passwordHash.startsWith('$2')).toBe(true);

    // Cookies must be HttpOnly
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('accessToken=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refreshToken=') && c.includes('HttpOnly'))).toBe(true);
  });

  it('rejects attempts to pass role/authority during public registration', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, role: 'SYSTEM_ADMIN' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects non-@dbu.edu.et email, weak password, and invalid name/studentIdNumber', async () => {
    const badEmail = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, email: 'student@gmail.com' });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.error.code).toBe('VALIDATION_ERROR');

    const weakPassword = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, password: 'weakpassword' });
    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body.error.code).toBe('VALIDATION_ERROR');

    const badName = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, fullName: '12345' });
    expect(badName.status).toBe(400);
    expect(badName.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate email or studentIdNumber with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(validStudent);

    const dupEmail = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, studentIdNumber: '1601999' });
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.error.code).toBe('DUPLICATE_ACCOUNT');

    const dupId = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, email: 'other@dbu.edu.et' });
    expect(dupId.status).toBe(409);
    expect(dupId.body.error.code).toBe('DUPLICATE_ACCOUNT');
  });

  it('rejects nonexistent or inactive department during registration without creating a user', async () => {
    const missingDept = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, departmentId: 'nonexistent-dept' });
    expect(missingDept.status).toBe(400);
    expect(missingDept.body.error.code).toBe('INVALID_DEPARTMENT');
    expect(missingDept.body.error.message).toBe(
      'Selected department does not exist or is inactive',
    );

    const inactiveDept = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validStudent, departmentId: 'dept-inactive' });
    expect(inactiveDept.status).toBe(400);
    expect(inactiveDept.body.error.code).toBe('INVALID_DEPARTMENT');
    expect(inactiveDept.body.error.message).toBe(
      'Selected department does not exist or is inactive',
    );
    expect(mockUsers).toHaveLength(0);
  });

  it('logs in with valid credentials and returns generic 401 for wrong password or unknown email', async () => {
    await request(app).post('/api/v1/auth/register').send(validStudent);

    const validLogin = await request(app).post('/api/v1/auth/login').send({
      email: validStudent.email,
      password: validStudent.password,
    });
    expect(validLogin.status).toBe(200);
    expect(validLogin.body.data.passwordHash).toBeUndefined();

    const wrongPassword = await request(app).post('/api/v1/auth/login').send({
      email: validStudent.email,
      password: 'WrongPassword!',
    });
    const unknownEmail = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@dbu.edu.et',
      password: validStudent.password,
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe('Invalid email or password');
    expect(unknownEmail.body.error.message).toBe('Invalid email or password');
  });

  it('sanitizes unexpected login service errors', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    const { authService } = await import('../../src/services/auth.service');
    const loginSpy = vi
      .spyOn(authService, 'login')
      .mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).post('/api/v1/auth/login').send({
      email: validStudent.email,
      password: validStudent.password,
    });

    loginSpy.mockRestore();
    expectSanitizedInternalServerError(response, internalError);
  });

  it('sanitizes unexpected registration errors without setting authentication cookies', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    const { authService } = await import('../../src/services/auth.service');
    const registerSpy = vi
      .spyOn(authService, 'registerStudent')
      .mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).post('/api/v1/auth/register').send(validStudent);

    expect(registerSpy).toHaveBeenCalledOnce();
    expect(registerSpy).toHaveBeenCalledWith(validStudent);
    expectSanitizedInternalServerError(response, internalError);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(mockUsers).toHaveLength(0);
    registerSpy.mockRestore();
  });

  it('clears authentication cookies when the refresh service fails unexpectedly', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    const refreshToken = 'refresh-token-for-service-error';
    const { authService } = await import('../../src/services/auth.service');
    const refreshSpy = vi
      .spyOn(authService, 'refresh')
      .mockRejectedValueOnce(new Error(internalError));

    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${refreshToken}`]);

    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(refreshSpy).toHaveBeenCalledWith(refreshToken);
    expectSanitizedInternalServerError(response, internalError);
    expectAuthCookiesCleared(response.headers['set-cookie'] as unknown as string[]);
    refreshSpy.mockRestore();
  });

  it('sanitizes unexpected /auth/me service errors without changing authentication cookies', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    const registration = await request(app).post('/api/v1/auth/register').send(validStudent);
    const cookies = registration.headers['set-cookie'] as unknown as string[];
    const userId = mockUsers[0]!.id;
    const { authService } = await import('../../src/services/auth.service');
    const getMeSpy = vi
      .spyOn(authService, 'getMe')
      .mockRejectedValueOnce(new Error(internalError));

    const response = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);

    expect(getMeSpy).toHaveBeenCalledOnce();
    expect(getMeSpy).toHaveBeenCalledWith(userId);
    expectSanitizedInternalServerError(response, internalError);
    expect(response.headers['set-cookie']).toBeUndefined();
    getMeSpy.mockRestore();
  });

  it('accesses /auth/me with valid cookie, refreshes session, and clears cookies on logout', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send(validStudent);
    const cookies = regRes.headers['set-cookie'] as unknown as string[];

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(validStudent.email);

    const refreshRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(refreshRes.status).toBe(200);

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', cookies);
    expect(logoutRes.status).toBe(200);
    const cleared = logoutRes.headers['set-cookie'] as unknown as string[];
    expectAuthCookiesCleared(cleared);
  });

  it('rejects missing, invalid, or expired tokens on protected routes and enforces RBAC', async () => {
    const noToken = await request(app).get('/api/v1/auth/me');
    expect(noToken.status).toBe(401);
    expect(noToken.body.error.code).toBe('UNAUTHORIZED');

    const badToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['accessToken=invalid.jwt.token']);
    expect(badToken.status).toBe(401);
    expect(badToken.body.error.code).toBe('INVALID_TOKEN');

    const expiredToken = jwt.sign(
      { sub: 'user-1', role: RoleName.STUDENT, type: 'access' },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: -1 },
    );
    const expired = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`accessToken=${expiredToken}`]);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('INVALID_TOKEN');

    const regRes = await request(app).post('/api/v1/auth/register').send(validStudent);
    const cookies = regRes.headers['set-cookie'] as unknown as string[];

    const express = (await import('express')).default;
    const cookieParser = (await import('cookie-parser')).default;
    const { authenticate } = await import('../../src/middlewares/authenticate');
    const { authorize } = await import('../../src/middlewares/authorize');
    const { errorHandler } = await import('../../src/middlewares/errorHandler');

    const rbacApp = express();
    rbacApp.use(cookieParser());
    rbacApp.get('/admin-only', authenticate, authorize(RoleName.SYSTEM_ADMIN), (_req, res) => {
      res.status(200).json({ success: true });
    });
    rbacApp.use(errorHandler);

    const forbidden = await request(rbacApp).get('/admin-only').set('Cookie', cookies);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects an expired refresh token without issuing replacement session cookies', async () => {
    const expiredRefreshToken = jwt.sign(
      { sub: 'user-1', type: 'refresh' },
      process.env.JWT_REFRESH_SECRET!,
      { expiresIn: -1 },
    );

    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${expiredRefreshToken}`]);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
    expectAuthCookiesCleared(response.headers['set-cookie'] as unknown as string[]);
  });

  it('rejects an invalid refresh token without issuing replacement session cookies', async () => {
    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', ['refreshToken=invalid.jwt.token']);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
    expectAuthCookiesCleared(response.headers['set-cookie'] as unknown as string[]);
  });

  it('rejects a missing refresh token and clears authentication cookies', async () => {
    const response = await request(app).post('/api/v1/auth/refresh');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expectAuthCookiesCleared(response.headers['set-cookie'] as unknown as string[]);
  });

  it('clears authentication cookies and succeeds on logout with missing or invalid refresh credentials', async () => {
    const missingCredentials = await request(app).post('/api/v1/auth/logout');
    expect(missingCredentials.status).toBe(200);
    expectAuthCookiesCleared(
      missingCredentials.headers['set-cookie'] as unknown as string[],
    );

    const invalidCredentials = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', ['refreshToken=invalid.jwt.token']);
    expect(invalidCredentials.status).toBe(200);
    expectAuthCookiesCleared(
      invalidCredentials.headers['set-cookie'] as unknown as string[],
    );
  });
});
