import { CaseStage, CaseStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  case: { findUnique: vi.fn() },
}));

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));

import { caseModel } from '../../src/models/case.model';

const input = {
  caseNumber: 'SAGMS-2026-0001',
  title: 'Appeal title',
  description: 'A sufficiently long appeal description for this test.',
  studentId: 'student-1',
  departmentId: 'department-1',
  categoryId: 'category-1',
  idempotencyKey: 'submission-key',
  idempotencyRequestHash: 'request-hash',
};

function createdCase() {
  return {
    id: 'case-1',
    caseNumber: input.caseNumber,
    title: input.title,
    description: input.description,
    currentStatus: CaseStatus.SUBMITTED,
    currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
    departmentId: input.departmentId,
    categoryId: input.categoryId,
    submissionDate: new Date('2026-12-18T00:00:00.000Z'),
  };
}

describe('caseModel.createWithInitialHistory', () => {
  it('creates the initial event through the same transaction client', async () => {
    const caseCreate = vi.fn().mockResolvedValue(createdCase());
    const historyCreate = vi.fn().mockResolvedValue({});
    const tx = { case: { create: caseCreate }, caseHistory: { create: historyCreate } } as never;

    await caseModel.createWithInitialHistory(tx, input);

    expect(caseCreate).toHaveBeenCalledOnce();
    expect(historyCreate).toHaveBeenCalledWith({
      data: {
        caseId: 'case-1',
        userId: input.studentId,
        activityDescription: 'CASE_SUBMITTED: Case SAGMS-2026-0001 submitted by student.',
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
      },
    });
  });

  it('propagates a failed case insert without creating success history', async () => {
    const caseError = new Error('Case insert failed');
    const caseCreate = vi.fn().mockRejectedValue(caseError);
    const historyCreate = vi.fn();
    const tx = { case: { create: caseCreate }, caseHistory: { create: historyCreate } } as never;

    await expect(caseModel.createWithInitialHistory(tx, input)).rejects.toBe(caseError);
    expect(historyCreate).not.toHaveBeenCalled();
  });

  it('rolls back case and history writes together when the transaction fails', async () => {
    const persistedCases: unknown[] = [];
    const persistedHistory: unknown[] = [];
    const transactionError = new Error('Transaction aborted');
    const tx = {
      case: {
        create: vi.fn(async () => {
          const record = createdCase();
          persistedCases.push(record);
          return record;
        }),
      },
      caseHistory: {
        create: vi.fn(async ({ data }: { data: unknown }) => {
          persistedHistory.push(data);
          return data;
        }),
      },
    } as never;

    async function mockedTransaction<T>(operation: (client: typeof tx) => Promise<T>): Promise<T> {
      const caseSnapshot = [...persistedCases];
      const historySnapshot = [...persistedHistory];
      try {
        return await operation(tx);
      } catch (error) {
        persistedCases.splice(0, persistedCases.length, ...caseSnapshot);
        persistedHistory.splice(0, persistedHistory.length, ...historySnapshot);
        throw error;
      }
    }

    await expect(
      mockedTransaction(async (client) => {
        await caseModel.createWithInitialHistory(client, input);
        throw transactionError;
      }),
    ).rejects.toBe(transactionError);

    expect(persistedCases).toEqual([]);
    expect(persistedHistory).toEqual([]);
  });
});
