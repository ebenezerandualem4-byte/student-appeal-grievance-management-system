import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findCase: vi.fn(),
  historyCount: vi.fn(),
  historyFindMany: vi.fn(),
  historyCreate: vi.fn(),
  canReadCase: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: { findUnique: mocks.findCase },
    caseHistory: {
      count: mocks.historyCount,
      findMany: mocks.historyFindMany,
      create: mocks.historyCreate,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock('../../src/services/authorization.service', () => ({
  canReadCase: mocks.canReadCase,
}));

import {
  CaseHistoryEventType,
  deriveCaseHistoryEventType,
  listCaseHistory,
  recordCaseHistory,
} from '../../src/services/case-history.service';

const student = {
  id: 'student-1',
  role: RoleName.STUDENT,
  departmentId: null,
};

const caseRecord = {
  id: 'case-1',
  studentId: student.id,
  departmentId: 'dept-1',
  currentStatus: CaseStatus.SUBMITTED,
  currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries));
});

describe('recordCaseHistory', () => {
  it('writes a typed event using the supplied transaction client', async () => {
    const txCreate = vi.fn().mockResolvedValue({});
    const tx = { caseHistory: { create: txCreate } } as never;

    await recordCaseHistory({
      tx,
      caseId: 'case-1',
      actorId: student.id,
      eventType: CaseHistoryEventType.CASE_SUBMITTED,
      description: '  Case   submitted.  ',
      previousStatus: null,
      newStatus: CaseStatus.SUBMITTED,
    });

    expect(txCreate).toHaveBeenCalledWith({
      data: {
        caseId: 'case-1',
        userId: student.id,
        activityDescription: 'CASE_SUBMITTED: Case submitted.',
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
      },
    });
    expect(mocks.historyCreate).not.toHaveBeenCalled();
  });

  it('derives event types from standardized and legacy descriptions', () => {
    expect(
      deriveCaseHistoryEventType('CASE_ESCALATED: Escalated for further review.'),
    ).toBe(CaseHistoryEventType.CASE_ESCALATED);
    expect(deriveCaseHistoryEventType('Case submitted by student')).toBe(
      CaseHistoryEventType.CASE_SUBMITTED,
    );
    expect(deriveCaseHistoryEventType('Unrecognized historical activity')).toBe(
      CaseHistoryEventType.CASE_STATUS_CHANGED,
    );
  });
});

describe('listCaseHistory', () => {
  it('returns chronological history with only safe actor data and derived event type', async () => {
    const activityDate = new Date('2026-12-18T08:00:00.000Z');
    mocks.findCase.mockResolvedValue(caseRecord);
    mocks.canReadCase.mockResolvedValue(true);
    mocks.historyCount.mockResolvedValue(1);
    mocks.historyFindMany.mockResolvedValue([{
      id: 'history-1',
      caseId: 'case-1',
      userId: student.id,
      activityDescription: 'CASE_SUBMITTED: Case submitted by student.',
      previousStatus: null,
      newStatus: CaseStatus.SUBMITTED,
      activityDate,
      user: { id: student.id, fullName: 'Student One' },
    }]);

    const result = await listCaseHistory(student, 'case-1', 1, 10);

    expect(mocks.canReadCase).toHaveBeenCalledWith(student, caseRecord);
    expect(mocks.historyFindMany).toHaveBeenCalledWith({
      where: { caseId: 'case-1' },
      orderBy: [{ activityDate: 'asc' }, { id: 'asc' }],
      skip: 0,
      take: 10,
      select: expect.objectContaining({
        user: { select: { id: true, fullName: true } },
      }),
    });
    expect(result).toEqual({
      events: [{
        id: 'history-1',
        caseId: 'case-1',
        actor: { id: student.id, name: 'Student One' },
        eventType: CaseHistoryEventType.CASE_SUBMITTED,
        activityDescription: 'CASE_SUBMITTED: Case submitted by student.',
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
        activityDate,
      }],
      pagination: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    });
  });

  it('returns 404 for a missing case and 403 when case access is denied', async () => {
    mocks.findCase.mockResolvedValue(null);

    await expect(listCaseHistory(student, 'missing-case', 1, 10)).rejects.toMatchObject({
      statusCode: 404,
      code: 'CASE_NOT_FOUND',
    });

    mocks.findCase.mockResolvedValue(caseRecord);
    mocks.canReadCase.mockResolvedValue(false);

    await expect(listCaseHistory(student, 'case-1', 1, 10)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(mocks.historyFindMany).not.toHaveBeenCalled();
  });
});
