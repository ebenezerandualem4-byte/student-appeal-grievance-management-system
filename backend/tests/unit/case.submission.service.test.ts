import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CaseStage, CaseStatus } from '@prisma/client';
import { ApiError } from '../../src/utils/apiError';

const mockAssertActiveDepartment = vi.fn();
const mockAssertActiveCategory = vi.fn();
const mockFindByStudentAndIdempotencyKey = vi.fn();
const mockFindLatestCaseNumberByPrefix = vi.fn();
const mockCreateWithInitialHistory = vi.fn();
const mockCreateCaseSubmittedNotification = vi.fn();
const mockTransaction = vi.fn();

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    $transaction: mockTransaction,
  },
}));

vi.mock('../../src/services/reference.service', () => ({
  referenceService: {
    assertActiveDepartment: mockAssertActiveDepartment,
    assertActiveCategory: mockAssertActiveCategory,
  },
}));

vi.mock('../../src/models/case.model', () => ({
  caseModel: {
    findByStudentAndIdempotencyKey: mockFindByStudentAndIdempotencyKey,
    findLatestCaseNumberByPrefix: mockFindLatestCaseNumberByPrefix,
    createWithInitialHistory: mockCreateWithInitialHistory,
  },
}));

vi.mock('../../src/services/notification.service', () => ({
  notificationService: {
    createCaseSubmittedNotification: mockCreateCaseSubmittedNotification,
  },
}));

describe('caseService.submitCase (Unit)', () => {
  const validInput = {
    departmentId: 'dept-active',
    categoryId: 'cat-active',
    description:
      'My final exam grade was recorded incorrectly and my review request was ignored by the instructor.',
  };
  const validIdempotencyKey = 'idem-key-12345678';

  beforeEach(() => {
    vi.clearAllMocks();
    mockFindByStudentAndIdempotencyKey.mockResolvedValue(null);
    mockAssertActiveDepartment.mockResolvedValue({
      id: 'dept-active',
      name: 'Test Department',
      description: null,
    });
    mockAssertActiveCategory.mockResolvedValue({
      id: 'cat-active',
      name: 'Academic-related',
      description: null,
    });
    mockCreateCaseSubmittedNotification.mockResolvedValue(undefined);
    mockTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({}),
    );
  });

  it('validates active department and category, creates Case and CaseHistory atomically, and notifies student', async () => {
    const year = new Date().getUTCFullYear();
    const expectedCaseNumber = `DBU-COC-${year}-0001`;
    const createdCase = {
      id: 'case-1',
      caseNumber: expectedCaseNumber,
      title: validInput.description.slice(0, 77).trimEnd() + '...',
      description: validInput.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date('2026-12-14T00:00:00.000Z'),
    };

    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockResolvedValue(createdCase);

    const { caseService } = await import('../../src/services/case.service');
    const result = await caseService.submitCase('student-1', validInput, validIdempotencyKey);

    expect(mockAssertActiveDepartment).toHaveBeenCalledWith('dept-active');
    expect(mockAssertActiveCategory).toHaveBeenCalledWith('cat-active');
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockCreateWithInitialHistory).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        caseNumber: expectedCaseNumber,
        studentId: 'student-1',
        departmentId: 'dept-active',
        categoryId: 'cat-active',
        description: validInput.description,
        idempotencyKey: validIdempotencyKey,
        idempotencyRequestHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(result.case.title.length).toBeLessThanOrEqual(80);
    expect(mockCreateCaseSubmittedNotification).toHaveBeenCalledWith(expect.objectContaining({
      studentId: 'student-1',
      caseId: 'case-1',
      caseNumber: expectedCaseNumber,
    }));
    expect(result).toEqual({
      case: createdCase,
      replayed: false,
    });
  });

  it('rejects inactive/nonexistent department without starting transaction or writing Case/CaseHistory', async () => {
    mockAssertActiveDepartment.mockRejectedValue(
      new ApiError(400, 'INVALID_DEPARTMENT', 'Selected department does not exist or is inactive'),
    );

    const { caseService } = await import('../../src/services/case.service');

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
    });

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockCreateWithInitialHistory).not.toHaveBeenCalled();
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('rejects inactive/nonexistent category without starting transaction or writing Case/CaseHistory', async () => {
    mockAssertActiveCategory.mockRejectedValue(
      new ApiError(
        400,
        'INVALID_CATEGORY',
        'Selected grievance category does not exist or is inactive',
      ),
    );

    const { caseService } = await import('../../src/services/case.service');

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CATEGORY',
    });

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockCreateWithInitialHistory).not.toHaveBeenCalled();
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('rolls back and propagates error when CaseHistory creation fails inside transaction', async () => {
    const dbError = new Error('CaseHistory insert failed');
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValue(dbError);

    const { caseService } = await import('../../src/services/case.service');

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toThrow('CaseHistory insert failed');
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('retries P2002 conflict on caseNumber in a fresh transaction and succeeds on subsequent attempt', async () => {
    const year = new Date().getUTCFullYear();
    const p2002CaseNumber = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['caseNumber'] },
    });
    const createdCase = {
      id: 'case-retry',
      caseNumber: `DBU-COC-${year}-0002`,
      title: 'Test title',
      description: validInput.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date(),
    };

    mockFindLatestCaseNumberByPrefix
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ caseNumber: `DBU-COC-${year}-0001` });
    mockCreateWithInitialHistory
      .mockRejectedValueOnce(p2002CaseNumber)
      .mockResolvedValueOnce(createdCase);

    const { caseService } = await import('../../src/services/case.service');
    const result = await caseService.submitCase('student-1', validInput, validIdempotencyKey);

    expect(mockTransaction).toHaveBeenCalledTimes(2);
    expect(result.replayed).toBe(false);
    expect(result.case.caseNumber).toBe(`DBU-COC-${year}-0002`);
  });

  it('does not retry unrelated P2002 errors', async () => {
    const unrelatedP2002 = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['id'] },
    });
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValue(unrelatedP2002);

    const { caseService } = await import('../../src/services/case.service');

    await expect(caseService.submitCase('student-1', validInput, validIdempotencyKey)).rejects.toBe(
      unrelatedP2002,
    );
    expect(mockTransaction).toHaveBeenCalledTimes(1);
  });

  it('enforces retry limit of 5 attempts on persistent caseNumber P2002 conflicts', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const p2002CaseNumber = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['caseNumber'] },
    });
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValue(p2002CaseNumber);

    const { caseService } = await import('../../src/services/case.service');

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'CASE_NUMBER_CONFLICT',
    });
    expect(mockTransaction).toHaveBeenCalledTimes(5);
    consoleSpy.mockRestore();
  });

  it('does not fail an already-created case when notification creation fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const year = new Date().getUTCFullYear();
    const createdCase = {
      id: 'case-1',
      caseNumber: `DBU-COC-${year}-0001`,
      title: 'Derived title',
      description: validInput.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date(),
    };

    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockResolvedValue(createdCase);

    vi.doUnmock('../../src/services/notification.service');
    const { notificationModel } = await import('../../src/models/notification.model');
    const notifSpy = vi
      .spyOn(notificationModel, 'create')
      .mockRejectedValueOnce(new Error('Notification DB timeout'));

    const { notificationService } = await import('../../src/services/notification.service');
    await expect(
      notificationService.createCaseSubmittedNotification({
        studentId: 'student-1',
        caseId: createdCase.id,
        caseNumber: createdCase.caseNumber,
      }),
    ).resolves.toBeUndefined();

    expect(consoleSpy).toHaveBeenCalled();
    notifSpy.mockRestore();
    consoleSpy.mockRestore();
  });

  it('replays existing case without re-validating references, starting a transaction, or sending notification', async () => {
    const { caseService, computeCaseRequestHash } = await import('../../src/services/case.service');
    const existingCase = {
      id: 'case-existing',
      caseNumber: 'DBU-COC-2026-0001',
      title: 'Derived title',
      description: validInput.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date('2026-12-14T00:00:00.000Z'),
    };

    mockFindByStudentAndIdempotencyKey.mockResolvedValue({
      ...existingCase,
      idempotencyRequestHash: computeCaseRequestHash(validInput),
    });

    const result = await caseService.submitCase('student-1', validInput, validIdempotencyKey);

    expect(result).toEqual({
      case: existingCase,
      replayed: true,
    });
    expect(mockAssertActiveDepartment).not.toHaveBeenCalled();
    expect(mockAssertActiveCategory).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockCreateWithInitialHistory).not.toHaveBeenCalled();
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('rejects with 409 IDEMPOTENCY_KEY_REUSED when existing idempotency key has a different payload hash', async () => {
    const { caseService } = await import('../../src/services/case.service');
    mockFindByStudentAndIdempotencyKey.mockResolvedValue({
      id: 'case-existing',
      caseNumber: 'DBU-COC-2026-0001',
      title: 'Derived title',
      description: 'Different original description',
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date('2026-12-14T00:00:00.000Z'),
      idempotencyRequestHash: '0'.repeat(64),
    });

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'IDEMPOTENCY_KEY_REUSED',
    });

    expect(mockAssertActiveDepartment).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('recovers from concurrent P2002 on idempotencyKey by returning the winning case as a replay', async () => {
    const { caseService, computeCaseRequestHash } = await import('../../src/services/case.service');
    const existingCase = {
      id: 'case-winner',
      caseNumber: 'DBU-COC-2026-0001',
      title: 'Derived title',
      description: validInput.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date('2026-12-14T00:00:00.000Z'),
    };
    const p2002Idempotency = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['studentId', 'idempotencyKey'] },
    });

    mockFindByStudentAndIdempotencyKey.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...existingCase,
      idempotencyRequestHash: computeCaseRequestHash(validInput),
    });
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValueOnce(p2002Idempotency);

    const result = await caseService.submitCase('student-1', validInput, validIdempotencyKey);

    expect(result).toEqual({
      case: existingCase,
      replayed: true,
    });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('throws 409 IDEMPOTENCY_KEY_REUSED when concurrent P2002 recovery finds a mismatched payload hash', async () => {
    const { caseService } = await import('../../src/services/case.service');
    const p2002Idempotency = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['studentId', 'idempotencyKey'] },
    });

    mockFindByStudentAndIdempotencyKey.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'case-winner',
      caseNumber: 'DBU-COC-2026-0001',
      title: 'Derived title',
      description: 'Other payload',
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: 'dept-active',
      categoryId: 'cat-active',
      submissionDate: new Date('2026-12-14T00:00:00.000Z'),
      idempotencyRequestHash: 'f'.repeat(64),
    });
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValueOnce(p2002Idempotency);

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });

  it('propagates bounded error when concurrent P2002 recovery cannot locate winning case after 3 attempts', async () => {
    const { caseService } = await import('../../src/services/case.service');
    const p2002Idempotency = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['studentId', 'idempotencyKey'] },
    });

    mockFindByStudentAndIdempotencyKey.mockResolvedValue(null);
    mockFindLatestCaseNumberByPrefix.mockResolvedValue(null);
    mockCreateWithInitialHistory.mockRejectedValueOnce(p2002Idempotency);

    await expect(
      caseService.submitCase('student-1', validInput, validIdempotencyKey),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'IDEMPOTENCY_CONFLICT',
    });
    // Initial lookup (1) + 3 bounded recovery lookups = 4 calls
    expect(mockFindByStudentAndIdempotencyKey).toHaveBeenCalledTimes(4);
    expect(mockCreateCaseSubmittedNotification).not.toHaveBeenCalled();
  });
});
