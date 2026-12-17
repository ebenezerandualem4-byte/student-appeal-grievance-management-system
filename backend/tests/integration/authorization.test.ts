import { describe, it, expect, beforeAll, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AccountStatus, CaseStatus, DocumentType, RoleName } from '@prisma/client';

interface TestUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  passwordHash: string;
  accountStatus: AccountStatus;
  departmentId: string | null;
  createdAt: Date;
  role: { name: RoleName };
}

const users: Record<string, TestUser> = {
  'student-a': {
    id: 'student-a',
    studentIdNumber: '1601522',
    fullName: 'Altaseb Chernet',
    email: 'altaseb@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-se',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'student-b': {
    id: 'student-b',
    studentIdNumber: '1601470',
    fullName: 'Abel Alelign',
    email: 'abel@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-cs',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'iac-1': {
    id: 'iac-1',
    studentIdNumber: null,
    fullName: 'IAC Member',
    email: 'iac@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
  },
  'dept-se-user': {
    id: 'dept-se-user',
    studentIdNumber: null,
    fullName: 'SE Head',
    email: 'se@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-se',
    createdAt: new Date(),
    role: { name: RoleName.DEPARTMENT },
  },
  'college-user': {
    id: 'college-user',
    studentIdNumber: null,
    fullName: 'College Dean',
    email: 'college@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.COLLEGE },
  },
  'avp-user': {
    id: 'avp-user',
    studentIdNumber: null,
    fullName: 'Academic VP',
    email: 'avp@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.ACADEMIC_VICE_PRESIDENT },
  },
  'president-user': {
    id: 'president-user',
    studentIdNumber: null,
    fullName: 'University President',
    email: 'president@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.PRESIDENT },
  },
  'admin-1': {
    id: 'admin-1',
    studentIdNumber: null,
    fullName: 'System Admin',
    email: 'admin@dbu.edu.et',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.SYSTEM_ADMIN },
  },
};

const cases = {
  'case-a-submitted': {
    id: 'case-a-submitted',
    studentId: 'student-a',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.SUBMITTED,
    currentLevel: 'INITIAL_APPEAL_COMMITTEE',
  },
  'case-a-dept': {
    id: 'case-a-dept',
    studentId: 'student-a',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: 'DEPARTMENT',
  },
  'case-b-dept-cs': {
    id: 'case-b-dept-cs',
    studentId: 'student-b',
    departmentId: 'dept-cs',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: 'DEPARTMENT',
  },
  'case-college': {
    id: 'case-college',
    studentId: 'student-a',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.COLLEGE_REVIEW,
    currentLevel: 'COLLEGE',
  },
  'case-avp': {
    id: 'case-avp',
    studentId: 'student-a',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.AVP_REVIEW,
    currentLevel: 'ACADEMIC_VICE_PRESIDENT',
  },
  'case-president': {
    id: 'case-president',
    studentId: 'student-a',
    departmentId: 'dept-se',
    currentStatus: CaseStatus.PRESIDENT_REVIEW,
    currentLevel: 'PRESIDENT',
  },
};

const documents = {
  'doc-a-evidence': {
    id: 'doc-a-evidence',
    documentType: DocumentType.EVIDENCE,
    uploadedById: 'student-a',
    case: cases['case-a-submitted'],
  },
  'doc-a-report': {
    id: 'doc-a-report',
    documentType: DocumentType.INVESTIGATION_REPORT,
    uploadedById: 'iac-1',
    case: cases['case-a-dept'],
  },
  'doc-a-authority-report': {
    id: 'doc-a-authority-report',
    documentType: DocumentType.AUTHORITY_REPORT,
    uploadedById: 'dept-se-user',
    case: cases['case-college'],
  },
  'doc-b-evidence': {
    id: 'doc-b-evidence',
    documentType: DocumentType.EVIDENCE,
    uploadedById: 'student-b',
    case: cases['case-b-dept-cs'],
  },
};

const notifications = {
  'notif-a': { id: 'notif-a', userId: 'student-a' },
  'notif-b': { id: 'notif-b', userId: 'student-b' },
};

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => {
        return where.id ? (users[where.id] ?? null) : null;
      }),
    },
    case: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return (cases as Record<string, (typeof cases)['case-a-submitted']>)[where.id] ?? null;
      }),
    },
    document: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return (
          (documents as Record<string, (typeof documents)['doc-a-evidence']>)[where.id] ?? null
        );
      }),
    },
    notification: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return (notifications as Record<string, { id: string; userId: string }>)[where.id] ?? null;
      }),
    },
    $disconnect: vi.fn(),
  },
}));

let testApp: Express;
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

  const jwtUtils = await import('../../src/utils/jwt');
  signAccessToken = jwtUtils.signAccessToken;

  const { authenticate } = await import('../../src/middlewares/authenticate');
  const { authorize, authorizePermission, authorizeSelfOrAdmin } =
    await import('../../src/middlewares/authorize');
  const { authorizeCaseAccess, authorizeDocumentAccess, authorizeNotificationAccess } =
    await import('../../src/middlewares/scopeGuard');
  const { Permissions } = await import('../../src/config/permissions');
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json());

  testApp.get('/cases/:id', authenticate, authorizeCaseAccess('id'), (_req, res) => {
    res.status(200).json({ success: true });
  });
  testApp.post(
    '/cases',
    authenticate,
    authorizePermission(Permissions.CASE_CREATE),
    (_req, res) => {
      res.status(201).json({ success: true });
    },
  );
  testApp.post(
    '/cases/:id/decisions',
    authenticate,
    authorizePermission(Permissions.DECISION_RECORD),
    authorizeCaseAccess('id'),
    (_req, res) => {
      res.status(201).json({ success: true });
    },
  );
  testApp.get(
    '/documents/:docId/download',
    authenticate,
    authorizeDocumentAccess('docId'),
    (_req, res) => {
      res.status(200).json({ success: true });
    },
  );
  testApp.get('/users/:id', authenticate, authorizeSelfOrAdmin('id'), (_req, res) => {
    res.status(200).json({ success: true });
  });
  testApp.post('/admin/users', authenticate, authorize(RoleName.SYSTEM_ADMIN), (_req, res) => {
    res.status(201).json({ success: true });
  });
  testApp.patch(
    '/notifications/:id/read',
    authenticate,
    authorizeNotificationAccess('id'),
    (_req, res) => {
      res.status(200).json({ success: true });
    },
  );

  testApp.use(errorHandler);
});

function cookieFor(userId: string): string {
  const user = users[userId]!;
  const token = signAccessToken({ sub: user.id, role: user.role.name });
  return `accessToken=${token}`;
}

describe('RBAC & Scope Authorization (Issue 05)', () => {
  it('allows a student to access own case, own evidence, and own profile, but denies cross-student access', async () => {
    const ownCase = await request(testApp)
      .get('/cases/case-a-submitted')
      .set('Cookie', [cookieFor('student-a')]);
    expect(ownCase.status).toBe(200);

    const otherCase = await request(testApp)
      .get('/cases/case-b-dept-cs')
      .set('Cookie', [cookieFor('student-a')]);
    expect(otherCase.status).toBe(403);

    const ownDoc = await request(testApp)
      .get('/documents/doc-a-evidence/download')
      .set('Cookie', [cookieFor('student-a')]);
    expect(ownDoc.status).toBe(200);

    const otherDoc = await request(testApp)
      .get('/documents/doc-b-evidence/download')
      .set('Cookie', [cookieFor('student-a')]);
    expect(otherDoc.status).toBe(403);

    const internalReport = await request(testApp)
      .get('/documents/doc-a-report/download')
      .set('Cookie', [cookieFor('student-a')]);
    expect(internalReport.status).toBe(403);

    const authorityReport = await request(testApp)
      .get('/documents/doc-a-authority-report/download')
      .set('Cookie', [cookieFor('student-a')]);
    expect(authorityReport.status).toBe(403);

    const ownProfile = await request(testApp)
      .get('/users/student-a')
      .set('Cookie', [cookieFor('student-a')]);
    expect(ownProfile.status).toBe(200);

    const otherProfile = await request(testApp)
      .get('/users/student-b')
      .set('Cookie', [cookieFor('student-a')]);
    expect(otherProfile.status).toBe(403);
  });

  it('restricts IAC to IAC-stage cases and denies escalated College cases', async () => {
    const iacCase = await request(testApp)
      .get('/cases/case-a-submitted')
      .set('Cookie', [cookieFor('iac-1')]);
    expect(iacCase.status).toBe(200);

    const collegeCase = await request(testApp)
      .get('/cases/case-college')
      .set('Cookie', [cookieFor('iac-1')]);
    expect(collegeCase.status).toBe(403);

    const collegeDoc = await request(testApp)
      .get('/documents/doc-a-authority-report/download')
      .set('Cookie', [cookieFor('iac-1')]);
    expect(collegeDoc.status).toBe(403);
  });

  it('restricts Department users to their own department and forwarded cases', async () => {
    const ownDept = await request(testApp)
      .post('/cases/case-a-dept/decisions')
      .set('Cookie', [cookieFor('dept-se-user')]);
    expect(ownDept.status).toBe(201);

    // Cross-department access denied
    const otherDept = await request(testApp)
      .get('/cases/case-b-dept-cs')
      .set('Cookie', [cookieFor('dept-se-user')]);
    expect(otherDept.status).toBe(403);

    // Un-forwarded IAC case denied
    const unforwarded = await request(testApp)
      .get('/cases/case-a-submitted')
      .set('Cookie', [cookieFor('dept-se-user')]);
    expect(unforwarded.status).toBe(403);

    // Previous Department authority can read/download documents after escalation
    const escalatedDoc = await request(testApp)
      .get('/documents/doc-a-authority-report/download')
      .set('Cookie', [cookieFor('dept-se-user')]);
    expect(escalatedDoc.status).toBe(200);
  });

  it('restricts College, Academic VP, and President to cases that reached their stage (read-only after escalation)', async () => {
    // College can see own stage and later stages, but not cases that never reached College.
    expect(
      (
        await request(testApp)
          .get('/cases/case-college')
          .set('Cookie', [cookieFor('college-user')])
      ).status,
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get('/cases/case-avp')
          .set('Cookie', [cookieFor('college-user')])
      ).status,
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get('/cases/case-a-dept')
          .set('Cookie', [cookieFor('college-user')])
      ).status,
    ).toBe(403);

    // AVP can see own/later stages, but not cases that never reached AVP.
    expect(
      (
        await request(testApp)
          .get('/cases/case-avp')
          .set('Cookie', [cookieFor('avp-user')])
      ).status,
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get('/cases/case-president')
          .set('Cookie', [cookieFor('avp-user')])
      ).status,
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get('/cases/case-college')
          .set('Cookie', [cookieFor('avp-user')])
      ).status,
    ).toBe(403);

    // President can see President/Court cases, but not earlier stages.
    expect(
      (
        await request(testApp)
          .get('/cases/case-president')
          .set('Cookie', [cookieFor('president-user')])
      ).status,
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get('/cases/case-a-dept')
          .set('Cookie', [cookieFor('president-user')])
      ).status,
    ).toBe(403);
  });

  it('allows System Admin on admin/user routes, denies non-admins, and blocks admin from confidential cases', async () => {
    const adminCreate = await request(testApp)
      .post('/admin/users')
      .set('Cookie', [cookieFor('admin-1')]);
    expect(adminCreate.status).toBe(201);

    const studentAdminAttempt = await request(testApp)
      .post('/admin/users')
      .set('Cookie', [cookieFor('student-a')]);
    expect(studentAdminAttempt.status).toBe(403);

    const adminConfidentialCase = await request(testApp)
      .get('/cases/case-a-dept')
      .set('Cookie', [cookieFor('admin-1')]);
    expect(adminConfidentialCase.status).toBe(403);
  });

  it('enforces notification ownership', async () => {
    const ownNotif = await request(testApp)
      .patch('/notifications/notif-a/read')
      .set('Cookie', [cookieFor('student-a')]);
    expect(ownNotif.status).toBe(200);

    const otherNotif = await request(testApp)
      .patch('/notifications/notif-b/read')
      .set('Cookie', [cookieFor('student-a')]);
    expect(otherNotif.status).toBe(403);
  });
});
