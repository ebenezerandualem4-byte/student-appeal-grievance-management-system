import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { AccountStatus, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import type { caseService as CaseServiceType } from '../../src/services/case.service';
import { generateNextCaseNumber, getCaseNumberPrefix } from '../../src/utils/caseNumber';

function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(
      'TEST_DATABASE_URL is required to run real database tests (must target localhost/127.0.0.1 and database sagms_test).',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use postgresql:// or postgres:// protocol.');
  }

  if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error(
      `Refusing to run real database tests against non-local host "${parsed.hostname}". Only localhost or 127.0.0.1 is allowed.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  if (dbName !== 'sagms_test') {
    throw new Error(
      `Refusing to run real database tests against database "${dbName}". Only "sagms_test" is allowed.`,
    );
  }

  return rawUrl;
}

describe.sequential('Case Submission Real PostgreSQL Transactions (Issue 08 - Phase 3.3)', () => {
  const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const deptId = `test-dept-i08-${runId}`;
  const deptName = `Test Issue08 Department ${runId}`;
  const studentId = `test-student-i08-${runId}`;
  const studentIdNumber = `TEST-I08-${runId}`;
  const studentEmail = `test.issue08.${runId}@example.invalid`;

  let prisma: PrismaClient;
  let caseService: typeof CaseServiceType;
  let activeCategoryId: string;

  beforeAll(async () => {
    const safeTestUrl = assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);

    // Override process env BEFORE dynamically importing env.ts / prisma.ts
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = safeTestUrl;
    process.env.DIRECT_URL = safeTestUrl;

    process.env.PORT = '5000';
    process.env.CORS_ORIGIN = 'http://localhost:3000';

    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';

    process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

    const prismaMod = await import('../../src/config/prisma');
    prisma = prismaMod.prisma;
    const caseServiceMod = await import('../../src/services/case.service');
    caseService = caseServiceMod.caseService;

    const studentRole = await prisma.role.findUnique({
      where: { name: RoleName.STUDENT },
      select: { id: true },
    });
    if (!studentRole) {
      throw new Error('Precondition failed: STUDENT role is not seeded in sagms_test.');
    }

    const activeCategory = await prisma.grievanceCategory.findFirst({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    if (!activeCategory) {
      throw new Error('Precondition failed: No active GrievanceCategory is seeded in sagms_test.');
    }
    activeCategoryId = activeCategory.id;

    await prisma.department.create({
      data: {
        id: deptId,
        name: deptName,
        description: 'Temporary department for Issue 08 real-DB transaction tests',
        isActive: true,
      },
    });

    await prisma.user.create({
      data: {
        id: studentId,
        studentIdNumber,
        fullName: 'Test Issue08 Student',
        email: studentEmail,
        passwordHash: 'test-only-not-for-login',
        accountStatus: AccountStatus.ACTIVE,
        roleId: studentRole.id,
        departmentId: deptId,
      },
    });
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    try {
      await prisma.notification.deleteMany({ where: { userId: studentId } });
      await prisma.caseHistory.deleteMany({ where: { userId: studentId } });
      await prisma.case.deleteMany({ where: { studentId } });
      await prisma.user.deleteMany({ where: { id: studentId } });
      await prisma.department.deleteMany({ where: { id: deptId } });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('commits Case, initial CaseHistory, and student Notification atomically in PostgreSQL', async () => {
    const description =
      'Real PostgreSQL integration test submission verifying atomic Case and CaseHistory creation.';

    const { case: submitted, replayed } = await caseService.submitCase(
      studentId,
      {
        departmentId: deptId,
        categoryId: activeCategoryId,
        description,
      },
      `db-commit-${runId}`,
    );

    expect(replayed).toBe(false);
    const year = new Date().getUTCFullYear();
    expect(submitted.caseNumber).toMatch(new RegExp(`^DBU-COC-${year}-\\d{4}$`));

    const cases = await prisma.case.findMany({
      where: { caseNumber: submitted.caseNumber },
    });
    expect(cases).toHaveLength(1);
    expect(cases[0]?.id).toBe(submitted.id);
    expect(cases[0]?.studentId).toBe(studentId);
    expect(cases[0]?.departmentId).toBe(deptId);
    expect(cases[0]?.categoryId).toBe(activeCategoryId);
    expect(cases[0]?.currentStatus).toBe(CaseStatus.SUBMITTED);
    expect(cases[0]?.currentLevel).toBe(CaseStage.INITIAL_APPEAL_COMMITTEE);
    expect(cases[0]?.title.length).toBeGreaterThan(0);
    expect(cases[0]?.title.length).toBeLessThanOrEqual(80);
    expect(description.startsWith(cases[0]!.title.replace(/\.\.\.$/, ''))).toBe(true);

    const histories = await prisma.caseHistory.findMany({
      where: { caseId: submitted.id },
    });
    expect(histories).toHaveLength(1);
    expect(histories[0]?.userId).toBe(studentId);
    expect(histories[0]?.previousStatus).toBeNull();
    expect(histories[0]?.newStatus).toBe(CaseStatus.SUBMITTED);

    const notifications = await prisma.notification.findMany({
      where: { userId: studentId, caseId: submitted.id },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.message).toContain(submitted.caseNumber);
  });

  it('rolls back Case creation in PostgreSQL when CaseHistory insertion fails via trigger', async () => {
    const fnName = `test_fail_case_history_${runId}`;
    const triggerName = `trg_test_fail_case_history_${runId}`;
    const rollbackDescription = `Rollback test ${runId}: CaseHistory trigger failure must roll back Case.`;

    const year = new Date().getUTCFullYear();
    const prefix = getCaseNumberPrefix(year);
    const latestBefore = await prisma.case.findFirst({
      where: { caseNumber: { startsWith: prefix } },
      orderBy: { caseNumber: 'desc' },
      select: { caseNumber: true },
    });
    const expectedAttemptedCaseNumber = generateNextCaseNumber(latestBefore?.caseNumber, year);

    let functionCreated = false;
    let triggerCreated = false;
    let testError: unknown;
    const cleanupErrors: Error[] = [];

    try {
      await prisma.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION "${fnName}"()
        RETURNS TRIGGER AS $$
        BEGIN
          IF NEW."userId" = '${studentId}' THEN
            RAISE EXCEPTION 'Forced test CaseHistory failure for rollback verification';
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
      `);
      functionCreated = true;

      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER "${triggerName}"
        BEFORE INSERT ON "CaseHistory"
        FOR EACH ROW
        EXECUTE FUNCTION "${fnName}"();
      `);
      triggerCreated = true;

      const rollbackKey = `db-rollback-${runId}`;
      await expect(
        caseService.submitCase(
          studentId,
          {
            departmentId: deptId,
            categoryId: activeCategoryId,
            description: rollbackDescription,
          },
          rollbackKey,
        ),
      ).rejects.toThrow(/Forced test CaseHistory failure for rollback verification/);

      const caseByNumber = await prisma.case.findUnique({
        where: { caseNumber: expectedAttemptedCaseNumber },
      });
      expect(caseByNumber).toBeNull();

      const caseByIdemKey = await prisma.case.findUnique({
        where: {
          studentId_idempotencyKey: {
            studentId,
            idempotencyKey: rollbackKey,
          },
        },
      });
      expect(caseByIdemKey).toBeNull();

      const casesByDescription = await prisma.case.findMany({
        where: { studentId, description: rollbackDescription },
      });
      expect(casesByDescription).toHaveLength(0);

      const historiesForAttempt = await prisma.caseHistory.findMany({
        where: {
          userId: studentId,
          activityDescription: { contains: expectedAttemptedCaseNumber },
        },
      });
      expect(historiesForAttempt).toHaveLength(0);

      const notificationsForAttempt = await prisma.notification.findMany({
        where: {
          userId: studentId,
          message: { contains: expectedAttemptedCaseNumber },
        },
      });
      expect(notificationsForAttempt).toHaveLength(0);
    } catch (err) {
      testError = err;
    } finally {
      if (triggerCreated) {
        try {
          await prisma.$executeRawUnsafe(
            `DROP TRIGGER IF EXISTS "${triggerName}" ON "CaseHistory";`,
          );
        } catch (err) {
          cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
        }
      }

      if (functionCreated) {
        try {
          await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${fnName}"();`);
        } catch (err) {
          cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }

    if (testError !== undefined && cleanupErrors.length > 0) {
      const testMessage = testError instanceof Error ? testError.message : String(testError);
      throw new Error(
        `${testMessage}; additionally failed to clean up PostgreSQL test artifacts: ${cleanupErrors.map((e) => e.message).join('; ')}`,
      );
    }

    if (testError !== undefined) {
      throw testError;
    }

    if (cleanupErrors.length > 0) {
      throw new Error(
        `Failed to clean up PostgreSQL test artifacts: ${cleanupErrors.map((e) => e.message).join('; ')}`,
      );
    }
  });

  it('allows multiple Case records with NULL idempotencyKey for the same student in PostgreSQL', async () => {
    const year = new Date().getUTCFullYear();
    const first = await prisma.case.create({
      data: {
        caseNumber: `DBU-COC-${year}-9801`,
        title: 'Legacy Null Idempotency 1',
        description: 'Legacy row without idempotency key 1',
        currentStatus: CaseStatus.SUBMITTED,
        currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
        studentId,
        departmentId: deptId,
        categoryId: activeCategoryId,
        idempotencyKey: null,
        idempotencyRequestHash: null,
      },
    });
    const second = await prisma.case.create({
      data: {
        caseNumber: `DBU-COC-${year}-9802`,
        title: 'Legacy Null Idempotency 2',
        description: 'Legacy row without idempotency key 2',
        currentStatus: CaseStatus.SUBMITTED,
        currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
        studentId,
        departmentId: deptId,
        categoryId: activeCategoryId,
        idempotencyKey: null,
        idempotencyRequestHash: null,
      },
    });

    expect(first.id).not.toBe(second.id);
    expect(first.idempotencyKey).toBeNull();
    expect(second.idempotencyKey).toBeNull();
  });

  it('handles concurrent identical submissions with the same Idempotency-Key atomically in PostgreSQL', async () => {
    const concurrentKey = `db-concurrent-same-${runId}`;
    const payload = {
      departmentId: deptId,
      categoryId: activeCategoryId,
      description: `Concurrent identical submission test ${runId} verifying single Case creation.`,
    };

    const [resA, resB] = await Promise.all([
      caseService.submitCase(studentId, payload, concurrentKey),
      caseService.submitCase(studentId, payload, concurrentKey),
    ]);

    expect(resA.case.id).toBe(resB.case.id);
    expect(resA.case.caseNumber).toBe(resB.case.caseNumber);
    expect([resA.replayed, resB.replayed].sort()).toEqual([false, true]);

    const cases = await prisma.case.findMany({
      where: { studentId, idempotencyKey: concurrentKey },
    });
    expect(cases).toHaveLength(1);

    const histories = await prisma.caseHistory.findMany({
      where: { caseId: resA.case.id },
    });
    expect(histories).toHaveLength(1);

    const notifications = await prisma.notification.findMany({
      where: { userId: studentId, caseId: resA.case.id },
    });
    expect(notifications).toHaveLength(1);
  });

  it('rejects one of two concurrent submissions with the same Idempotency-Key and different payloads (409)', async () => {
    const conflictKey = `db-concurrent-diff-${runId}`;
    const payloadA = {
      departmentId: deptId,
      categoryId: activeCategoryId,
      description: `Concurrent conflicting payload A ${runId} for idempotency verification.`,
    };
    const payloadB = {
      departmentId: deptId,
      categoryId: activeCategoryId,
      description: `Concurrent conflicting payload B ${runId} for idempotency verification.`,
    };

    const outcomes = await Promise.allSettled([
      caseService.submitCase(studentId, payloadA, conflictKey),
      caseService.submitCase(studentId, payloadB, conflictKey),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0]?.status === 'rejected') {
      expect(rejected[0].reason).toMatchObject({
        statusCode: 409,
        code: 'IDEMPOTENCY_KEY_REUSED',
      });
    }

    const cases = await prisma.case.findMany({
      where: { studentId, idempotencyKey: conflictKey },
    });
    expect(cases).toHaveLength(1);
  });
});
