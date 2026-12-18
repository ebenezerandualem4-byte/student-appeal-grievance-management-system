import { describe, it, expect, beforeAll, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import {
  AccountStatus,
  AuthorityLevel,
  CaseStatus,
  DocumentType,
  RoleName,
} from '@prisma/client';

const mockCreateSignedUrl = vi.fn(async () => ({
  data: { signedUrl: 'https://example.supabase.co/storage/v1/object/sign/case-documents/secret?token=abc' },
  error: null,
}));

const testUsers = {
  'student-1': {
    id: 'student-1',
    studentIdNumber: '1601522',
    fullName: 'Altaseb Chernet',
    email: 'altaseb@dbu.edu.et',
    passwordHash: '$2b$12$secretHashNeverExpose',
    accountStatus: AccountStatus.ACTIVE,
    roleId: 'role-student',
    departmentId: 'dept-se',
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 'role-student', name: RoleName.STUDENT },
    department: { id: 'dept-se', name: 'Software Engineering' },
  },
  'student-2': {
    id: 'student-2',
    studentIdNumber: '1601470',
    fullName: 'Abel Alelign',
    email: 'abel@dbu.edu.et',
    passwordHash: '$2b$12$secretHashNeverExpose2',
    accountStatus: AccountStatus.ACTIVE,
    roleId: 'role-student',
    departmentId: 'dept-cs',
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 'role-student', name: RoleName.STUDENT },
    department: { id: 'dept-cs', name: 'Computer Science' },
  },
  'dept-se': {
    id: 'dept-se',
    studentIdNumber: null,
    fullName: 'SE Head',
    email: 'dept.se@dbu.edu.et',
    passwordHash: '$2b$12$secretHashNeverExpose3',
    accountStatus: AccountStatus.ACTIVE,
    roleId: 'role-dept',
    departmentId: 'dept-se',
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 'role-dept', name: RoleName.DEPARTMENT },
    department: { id: 'dept-se', name: 'Software Engineering' },
  },
};

const testCases = {
  'case-se': {
    id: 'case-se',
    studentId: 'student-1',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: AuthorityLevel.DEPARTMENT,
  },
  'case-cs': {
    id: 'case-cs',
    studentId: 'student-2',
    departmentId: 'dept-cs',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: AuthorityLevel.DEPARTMENT,
  },
};

const testDocuments = {
  'doc-se-report': {
    id: 'doc-se-report',
    documentType: DocumentType.INVESTIGATION_REPORT,
    uploadedById: 'iac-1',
    storagePath: 'cases/case-se/secret-report.pdf',
    case: testCases['case-se'],
  },
  'doc-cs-evidence': {
    id: 'doc-cs-evidence',
    documentType: DocumentType.EVIDENCE,
    uploadedById: 'student-2',
    storagePath: 'cases/case-cs/secret-evidence.pdf',
    case: testCases['case-cs'],
  },
};

vi.mock('../../src/config/supabase', () => ({
  STORAGE_BUCKET: 'case-documents',
  supabaseAdmin: {
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: mockCreateSignedUrl,
      })),
    },
  },
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.id) return (testUsers as Record<string, (typeof testUsers)['student-1']>)[where.id] ?? null;
        if (where.email) {
          return Object.values(testUsers).find((u) => u.email === where.email) ?? null;
        }
        return null;
      }),
    },
    case: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return (testCases as Record<string, (typeof testCases)['case-se']>)[where.id] ?? null;
      }),
    },
    document: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return (testDocuments as Record<string, (typeof testDocuments)['doc-se-report']>)[where.id] ?? null;
      }),
    },
    $disconnect: vi.fn(),
  },
}));

let app: Express;
let signAccessToken: (payload: { sub: string; role: RoleName }) => string;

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

  const jwtUtils = await import('../../src/utils/jwt');
  signAccessToken = jwtUtils.signAccessToken;
});

function cookieFor(userId: keyof typeof testUsers): string {
  const user = testUsers[userId];
  return `accessToken=${signAccessToken({ sub: user.id, role: user.role.name })}`;
}

describe('Security & Confidentiality Verification (Issue 20)', () => {
  it('sets HttpOnly and SameSite=Lax cookies, and enables Secure flag in production', async () => {
    const bcrypt = await import('bcryptjs');
    testUsers['student-1'].passwordHash = await bcrypt.hash('StrongPass@123', 10);

    const devRes = await request(app).post('/api/v1/auth/login').send({
      email: 'altaseb@dbu.edu.et',
      password: 'StrongPass@123',
    });
    expect(devRes.status).toBe(200);
    const devCookies = devRes.headers['set-cookie'] as unknown as string[];
    expect(devCookies.some((c) => c.startsWith('accessToken=') && c.includes('HttpOnly'))).toBe(true);
    expect(devCookies.some((c) => c.includes('SameSite=Lax'))).toBe(true);
    expect(devRes.body.data.passwordHash).toBeUndefined();

    // Verify production Secure cookie flag directly
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    vi.resetModules();

    const { authController } = await import('../../src/controllers/auth.controller');
    const prodApp = express();
    prodApp.use(express.json());
    prodApp.post('/login', authController.login);

    const prodRes = await request(prodApp).post('/login').send({
      email: 'altaseb@dbu.edu.et',
      password: 'StrongPass@123',
    });
    const prodCookies = prodRes.headers['set-cookie'] as unknown as string[];
    expect(prodCookies.some((c) => c.includes('HttpOnly') && c.includes('Secure'))).toBe(true);

    process.env.NODE_ENV = prevNodeEnv;
  });

  it('denies student-to-student case access and cross-department access', async () => {
    const { authenticate } = await import('../../src/middlewares/authenticate');
    const { authorizeCaseAccess } = await import('../../src/middlewares/scopeGuard');
    const { errorHandler } = await import('../../src/middlewares/errorHandler');

    const guardedApp = express();
    guardedApp.use(cookieParser());
    guardedApp.get('/cases/:id', authenticate, authorizeCaseAccess('id'), (_req, res) => {
      res.status(200).json({ success: true });
    });
    guardedApp.use(errorHandler);

    // Student 1 cannot access Student 2's case
    const crossStudent = await request(guardedApp)
      .get('/cases/case-cs')
      .set('Cookie', [cookieFor('student-1')]);
    expect(crossStudent.status).toBe(403);

    // SE Department cannot access CS Department's case
    const crossDept = await request(guardedApp)
      .get('/cases/case-cs')
      .set('Cookie', [cookieFor('dept-se')]);
    expect(crossDept.status).toBe(403);
  });

  it('denies unauthorized access to investigation reports and private document signed URLs', async () => {
    mockCreateSignedUrl.mockClear();

    // Student cannot access IAC investigation reports endpoint
    const studentReports = await request(app)
      .get('/api/v1/cases/case-se/investigation-reports')
      .set('Cookie', [cookieFor('student-1')]);
    expect(studentReports.status).toBe(403);

    // Student cannot download internal investigation report document
    const studentDownloadReport = await request(app)
      .get('/api/v1/documents/doc-se-report/download')
      .set('Cookie', [cookieFor('student-1')]);
    expect(studentDownloadReport.status).toBe(403);

    // Student 1 cannot download Student 2's evidence
    const crossStudentDownload = await request(app)
      .get('/api/v1/documents/doc-cs-evidence/download')
      .set('Cookie', [cookieFor('student-1')]);
    expect(crossStudentDownload.status).toBe(403);

    // Signed URL generator was never invoked for unauthorized requests
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it('blocks role escalation via registration body tampering and admin endpoints', async () => {
    const tamperedRegister = await request(app).post('/api/v1/auth/register').send({
      studentIdNumber: '1601999',
      fullName: 'Tamper Test',
      email: 'tamper@dbu.edu.et',
      departmentId: 'dept-se',
      password: 'StrongPassword123!',
      role: RoleName.SYSTEM_ADMIN,
    });
    expect(tamperedRegister.status).toBe(400);
    expect(tamperedRegister.body.error.code).toBe('VALIDATION_ERROR');

    const studentAssignRole = await request(app)
      .patch('/api/v1/admin/users/student-1/role')
      .set('Cookie', [cookieFor('student-1')])
      .send({ role: RoleName.SYSTEM_ADMIN });
    expect(studentAssignRole.status).toBe(403);
    expect(studentAssignRole.body.error.code).toBe('FORBIDDEN');
  });
});
