import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseStage, CaseStatus } from '@prisma/client';

const { prismaMock, txMock, assertActiveDepartment, assertActiveCategory } = vi.hoisted(() => {
  const txMock = {
    case: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    caseHistory: { create: vi.fn() },
    notification: { create: vi.fn() },
  };

  return {
    txMock,
    assertActiveDepartment: vi.fn(),
    assertActiveCategory: vi.fn(),
    prismaMock: {
      case: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    },
  };
});

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));
vi.mock('../../src/models/notification.model', () => ({
  notificationModel: { create: vi.fn() },
}));
vi.mock('../../src/services/reference.service', () => ({
  referenceService: {
    assertActiveDepartment,
    assertActiveCategory,
  },
}));

import { caseService } from '../../src/services/case.service';

const input = {
  departmentId: 'dept-active',
  categoryId: 'cat-active',
  description:
    'My final exam grade was recorded incorrectly and my review request was ignored by the instructor.',
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.case.findUnique.mockResolvedValue(null);
  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof txMock) => Promise<unknown>) => callback(txMock),
  );
  txMock.case.findFirst.mockResolvedValue(null);
  txMock.caseHistory.create.mockResolvedValue({});
  assertActiveDepartment.mockResolvedValue({ id: input.departmentId, name: 'Test department' });
  assertActiveCategory.mockResolvedValue({ id: input.categoryId, name: 'Academic-related' });
});

describe('case submission notification failure', () => {
  it('logs a failed notification and returns the submitted case with its initial history', async () => {
    const year = new Date().getUTCFullYear();
    const createdCase = {
      id: 'case-notification-failure',
      caseNumber: `DBU-COC-${year}-0001`,
      title: input.description,
      description: input.description,
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      departmentId: input.departmentId,
      categoryId: input.categoryId,
      submissionDate: new Date('2026-12-19T00:00:00.000Z'),
    };
    const notificationError = new Error('Notification DB timeout');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    txMock.case.create.mockResolvedValue(createdCase);
    txMock.notification.create.mockRejectedValue(notificationError);

    const result = await caseService.submitCase('student-1', input, 'idem-key-12345678');

    expect(result).toEqual({ case: createdCase, replayed: false });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(txMock.case.create).toHaveBeenCalledTimes(1);
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId: createdCase.id,
        userId: 'student-1',
        activityDescription: `CASE_SUBMITTED: Case ${createdCase.caseNumber} submitted by student.`,
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'student-1',
        caseId: createdCase.id,
        title: 'Case submitted',
        message: `Your case ${createdCase.caseNumber} has been submitted for review.`,
      },
    });
    expect(consoleSpy).toHaveBeenCalledWith('Failed to create case submission notification');

    consoleSpy.mockRestore();
  });
});
