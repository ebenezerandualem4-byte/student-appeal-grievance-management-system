import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AccountStatus, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

interface MockCaseRecord {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
  studentId: string;
  departmentId: string;
  categoryId: string;
  idempotencyKey: string | null;
  idempotencyRequestHash: string | null;
  submissionDate: Date;
}

interface MockHistoryRecord {
  id: string;
  caseId: string;
  userId: string;
  activityDescription: string;
  previousStatus: CaseStatus | null;
  newStatus: CaseStatus;
}

interface MockNotificationRecord {
  id: string;
  userId: string;
  caseId: string | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}

const mockDepartments = [
  { id: 'dept-active', name: 'Active Department', description: 'Active', isActive: true },
  { id: 'dept-inactive', name: 'Inactive Department', description: 'Inactive', isActive: false },
];

const mockCategories = [
  { id: 'cat-active', name: 'Academic-related', description: 'Active', isActive: true },
  { id: 'cat-inactive', name: 'Retired Category', description: 'Inactive', isActive: false },
];

const mockUsers = {
  'student-1': {
    id: 'student-1',
    studentIdNumber: 'TEST-1001',
    fullName: 'Test Student',
    email: 'student@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-active',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'student-2': {
    id: 'student-2',
    studentIdNumber: 'TEST-1002',
    fullName: 'Second Student',
    email: 'student2@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-active',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'staff-dept': {
    id: 'staff-dept',
    studentIdNumber: null,
    fullName: 'Department Staff',
    email: 'dept@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-active',
    createdAt: new Date(),
    role: { name: RoleName.DEPARTMENT },
  },
};

let mockCases: MockCaseRecord[] = [];
let mockHistories: MockHistoryRecord[] = [];
let mockNotifications: MockNotificationRecord[] = [];
let failNotificationCreate = false;
let failTransactionWith: Error | null = null;

vi.mock('../../src/config/prisma', () => {
  const txClient = {
    case: {
      findFirst: vi.fn(async ({ where }: { where: { caseNumber: { startsWith: string } } }) => {
        const prefix = where.caseNumber.startsWith;
        const matching = mockCases
          .filter((c) => c.caseNumber.startsWith(prefix))
          .sort((a, b) => b.caseNumber.localeCompare(a.caseNumber));
        return matching[0] ? { caseNumber: matching[0].caseNumber } : null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            caseNumber: string;
            title: string;
            description: string;
            currentStatus: CaseStatus;
            currentLevel: CaseStage;
            studentId: string;
            departmentId: string;
            categoryId: string;
            idempotencyKey?: string | null;
            idempotencyRequestHash?: string | null;
          };
        }) => {
          if (
            data.idempotencyKey &&
            mockCases.some(
              (c) => c.studentId === data.studentId && c.idempotencyKey === data.idempotencyKey,
            )
          ) {
            throw Object.assign(new Error('Unique constraint failed'), {
              code: 'P2002',
              meta: { target: ['studentId', 'idempotencyKey'] },
            });
          }

          const created: MockCaseRecord = {
            id: `case-${mockCases.length + 1}`,
            caseNumber: data.caseNumber,
            title: data.title,
            description: data.description,
            currentStatus: data.currentStatus,
            currentLevel: data.currentLevel,
            studentId: data.studentId,
            departmentId: data.departmentId,
            categoryId: data.categoryId,
            idempotencyKey: data.idempotencyKey ?? null,
            idempotencyRequestHash: data.idempotencyRequestHash ?? null,
            submissionDate: new Date('2026-12-14T00:00:00.000Z'),
          };
          mockCases.push(created);
          return {
            id: created.id,
            caseNumber: created.caseNumber,
            title: created.title,
            description: created.description,
            currentStatus: created.currentStatus,
            currentLevel: created.currentLevel,
            departmentId: created.departmentId,
            categoryId: created.categoryId,
            submissionDate: created.submissionDate,
          };
        },
      ),
    },
    caseHistory: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            caseId: string;
            userId: string;
            activityDescription: string;
            previousStatus: CaseStatus | null;
            newStatus: CaseStatus;
          };
        }) => {
          const entry: MockHistoryRecord = {
            id: `history-${mockHistories.length + 1}`,
            ...data,
          };
          mockHistories.push(entry);
          return entry;
        },
      ),
    },
    notification: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { userId: string; caseId: string | null; title: string; message: string };
        }) => {
          if (failNotificationCreate) {
            throw new Error('Notification service unavailable');
          }
          const notif: MockNotificationRecord = {
            id: `notif-${mockNotifications.length + 1}`,
            ...data,
            isRead: false,
            createdAt: new Date(),
          };
          mockNotifications.push(notif);
          return notif;
        },
      ),
    },
  };

  return {
    prisma: {
      case: {
        findUnique: vi.fn(
          async ({
            where,
          }: {
            where: { studentId_idempotencyKey?: { studentId: string; idempotencyKey: string } };
          }) => {
            const key = where.studentId_idempotencyKey;
            if (!key) return null;
            const found = mockCases.find(
              (c) => c.studentId === key.studentId && c.idempotencyKey === key.idempotencyKey,
            );
            if (!found) return null;
            return {
              id: found.id,
              caseNumber: found.caseNumber,
              title: found.title,
              description: found.description,
              currentStatus: found.currentStatus,
              currentLevel: found.currentLevel,
              departmentId: found.departmentId,
              categoryId: found.categoryId,
              submissionDate: found.submissionDate,
              idempotencyRequestHash: found.idempotencyRequestHash,
            };
          },
        ),
      },
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => {
          return where.id
            ? ((mockUsers as Record<string, (typeof mockUsers)['student-1']>)[where.id] ?? null)
            : null;
        }),
      },
      department: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          return mockDepartments.find((d) => d.id === where.id) ?? null;
        }),
      },
      grievanceCategory: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          return mockCategories.find((c) => c.id === where.id) ?? null;
        }),
      },
      notification: {
        create: vi.fn(
          async ({
            data,
          }: {
            data: { userId: string; caseId: string | null; title: string; message: string };
          }) => {
            if (failNotificationCreate) {
              throw new Error('Notification service unavailable');
            }
            const notif: MockNotificationRecord = {
              id: `notif-${mockNotifications.length + 1}`,
              ...data,
              isRead: false,
              createdAt: new Date(),
            };
            mockNotifications.push(notif);
            return notif;
          },
        ),
      },
      $transaction: vi.fn(async (cb: (tx: typeof txClient) => Promise<unknown>) => {
        if (failTransactionWith) throw failTransactionWith;
        return cb(txClient);
      }),
    },
  };
});

vi.mock('../../src/utils/jwt', () => ({
  verifyAccessToken: vi.fn((token: string) => {
    if (token === 'valid-student-token') {
      return { sub: 'student-1', role: RoleName.STUDENT, type: 'access' };
    }
    if (token === 'valid-student-2-token') {
      return { sub: 'student-2', role: RoleName.STUDENT, type: 'access' };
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

  const caseRouter = (await import('../../src/routes/case.routes')).default;
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/v1/cases', caseRouter);
  testApp.use(errorHandler);
});

beforeEach(() => {
  mockCases = [];
  mockHistories = [];
  mockNotifications = [];
  failNotificationCreate = false;
  failTransactionWith = null;
  vi.clearAllMocks();
});

describe('POST /api/v1/cases (Issue 08 - Case Submission)', () => {
  const validPayload = {
    departmentId: 'dept-active',
    categoryId: 'cat-active',
    description:
      'I am appealing my final examination grade because my documented lab score was omitted.',
  };
  const validIdempotencyKey = 'idem-key-12345678';

  it('returns 401 when unauthenticated', async () => {
    const res = await request(testApp).post('/api/v1/cases').send(validPayload);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(mockCases).toHaveLength(0);
  });

  it('returns 403 when authenticated user is not a STUDENT', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-dept-token'])
      .send(validPayload);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(mockCases).toHaveLength(0);
  });

  it('returns 400 VALIDATION_ERROR for missing fields, short/long description, or protected/unknown fields', async () => {
    const invalidPayloads = [
      {},
      { departmentId: '', categoryId: 'cat-active', description: validPayload.description },
      { departmentId: 'dept-active', categoryId: 'cat-active', description: 'Too short' },
      {
        departmentId: 'dept-active',
        categoryId: 'cat-active',
        description: 'A'.repeat(5001),
      },
      { ...validPayload, title: 'Client Title Not Allowed' },
      { ...validPayload, studentId: 'student-other' },
      { ...validPayload, caseNumber: 'DBU-COC-2026-9999' },
      { ...validPayload, currentStatus: CaseStatus.RESOLVED_CLOSED },
      { ...validPayload, currentLevel: CaseStage.CLOSED },
    ];

    for (const payload of invalidPayloads) {
      const res = await request(testApp)
        .post('/api/v1/cases')
        .set('Cookie', ['accessToken=valid-student-token'])
        .set('Idempotency-Key', validIdempotencyKey)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(mockCases).toHaveLength(0);
    expect(mockHistories).toHaveLength(0);
  });

  it('returns 400 VALIDATION_ERROR when Idempotency-Key header is missing or malformed', async () => {
    const missingRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .send(validPayload);

    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');

    const invalidKeys = [
      '',
      '   ',
      'short',
      'A'.repeat(129),
      'invalid key with spaces',
      'bad/key!',
    ];
    for (const badKey of invalidKeys) {
      const res = await request(testApp)
        .post('/api/v1/cases')
        .set('Cookie', ['accessToken=valid-student-token'])
        .set('Idempotency-Key', badKey)
        .send(validPayload);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(mockCases).toHaveLength(0);
    expect(mockHistories).toHaveLength(0);
  });

  it('returns 400 INVALID_DEPARTMENT and INVALID_CATEGORY without creating records', async () => {
    const missingDept = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', 'idem-ref-missing-dept')
      .send({ ...validPayload, departmentId: 'missing-dept' });
    expect(missingDept.status).toBe(400);
    expect(missingDept.body.error.code).toBe('INVALID_DEPARTMENT');

    const inactiveDept = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', 'idem-ref-inactive-dept')
      .send({ ...validPayload, departmentId: 'dept-inactive' });
    expect(inactiveDept.status).toBe(400);
    expect(inactiveDept.body.error.code).toBe('INVALID_DEPARTMENT');

    const missingCat = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', 'idem-ref-missing-cat')
      .send({ ...validPayload, categoryId: 'missing-cat' });
    expect(missingCat.status).toBe(400);
    expect(missingCat.body.error.code).toBe('INVALID_CATEGORY');

    const inactiveCat = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', 'idem-ref-inactive-cat')
      .send({ ...validPayload, categoryId: 'cat-inactive' });
    expect(inactiveCat.status).toBe(400);
    expect(inactiveCat.body.error.code).toBe('INVALID_CATEGORY');

    expect(mockCases).toHaveLength(0);
    expect(mockHistories).toHaveLength(0);
  });

  it('submits case successfully with 201, DBU-COC-YYYY-XXXX, initial CaseHistory, and notification', async () => {
    const year = new Date().getUTCFullYear();
    const res = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Case submitted successfully');
    expect(res.body.data.caseNumber).toMatch(new RegExp(`^DBU-COC-${year}-\\d{4}$`));
    expect(res.body.data.caseNumber).toBe(`DBU-COC-${year}-0001`);
    expect(res.body.data.currentStatus).toBe(CaseStatus.SUBMITTED);
    expect(res.body.data.currentLevel).toBe(CaseStage.INITIAL_APPEAL_COMMITTEE);
    expect(res.body.data.departmentId).toBe('dept-active');
    expect(res.body.data.categoryId).toBe('cat-active');
    expect(res.body.data.title.length).toBeLessThanOrEqual(80);
    expect(res.body.data.idempotencyKey).toBeUndefined();
    expect(res.body.data.idempotencyRequestHash).toBeUndefined();

    expect(mockCases).toHaveLength(1);
    expect(mockCases[0]?.studentId).toBe('student-1');

    expect(mockHistories).toHaveLength(1);
    expect(mockHistories[0]).toMatchObject({
      caseId: res.body.data.id,
      userId: 'student-1',
      previousStatus: null,
      newStatus: CaseStatus.SUBMITTED,
    });

    expect(mockNotifications).toHaveLength(1);
    expect(mockNotifications[0]?.userId).toBe('student-1');
    expect(mockNotifications[0]?.message).toContain(`DBU-COC-${year}-0001`);
  });

  it('returns 201 even if submission notification creation fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    failNotificationCreate = true;

    const res = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', 'idem-notif-fail-01')
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(mockCases).toHaveLength(1);
    expect(mockHistories).toHaveLength(1);
    expect(mockNotifications).toHaveLength(0);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('returns a sanitized error when the submission transaction fails without recording partial data', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    failTransactionWith = new Error(internalError);

    const response = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expectSanitizedInternalServerError(response, internalError);
    expect(mockCases).toHaveLength(0);
    expect(mockHistories).toHaveLength(0);
    expect(mockNotifications).toHaveLength(0);
  });

  it('replays identical sequential request with 200 without creating duplicate Case, CaseHistory, or Notification', async () => {
    const firstRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expect(firstRes.status).toBe(201);

    const replayRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expect(replayRes.status).toBe(200);
    expect(replayRes.body.success).toBe(true);
    expect(replayRes.body.data).toEqual(firstRes.body.data);
    expect(replayRes.body.data.idempotencyKey).toBeUndefined();
    expect(replayRes.body.data.idempotencyRequestHash).toBeUndefined();
    expect(mockCases).toHaveLength(1);
    expect(mockHistories).toHaveLength(1);
    expect(mockNotifications).toHaveLength(1);
  });

  it('returns 409 IDEMPOTENCY_KEY_REUSED when reusing an Idempotency-Key with a different payload', async () => {
    const firstRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expect(firstRes.status).toBe(201);

    const conflictRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send({
        ...validPayload,
        description:
          'A completely different grievance description sent with the same idempotency key.',
      });

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.success).toBe(false);
    expect(conflictRes.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(mockCases).toHaveLength(1);
    expect(mockHistories).toHaveLength(1);
    expect(mockNotifications).toHaveLength(1);
  });

  it('scopes Idempotency-Key per student so different students can use the same key', async () => {
    const firstStudentRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    const secondStudentRes = await request(testApp)
      .post('/api/v1/cases')
      .set('Cookie', ['accessToken=valid-student-2-token'])
      .set('Idempotency-Key', validIdempotencyKey)
      .send(validPayload);

    expect(firstStudentRes.status).toBe(201);
    expect(secondStudentRes.status).toBe(201);
    expect(secondStudentRes.body.data.id).not.toBe(firstStudentRes.body.data.id);
    expect(secondStudentRes.body.data.caseNumber).not.toBe(firstStudentRes.body.data.caseNumber);
    expect(mockCases).toHaveLength(2);
    expect(mockHistories).toHaveLength(2);
    expect(mockNotifications).toHaveLength(2);
  });
});
