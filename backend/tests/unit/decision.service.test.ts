import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  RoleName,
} from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    decision: { create: vi.fn() },
    caseEscalation: { create: vi.fn() },
    caseHistory: { create: vi.fn() },
    notification: { create: vi.fn() },
  };

  return {
    txMock,
    prismaMock: {
      $transaction: vi.fn(),
    },
  };
});

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));

import { decisionService } from '../../src/services/decision.service';

const caseId = 'clx1234567890abcdefghij';
const departmentId = 'dept-1';
const studentId = 'student-user';
const caseNumber = 'DBU-COC-2026-0001';
const caseTitle = 'Grade appeal';

const departmentActor = {
  id: 'department-user',
  role: RoleName.DEPARTMENT,
  departmentId,
};

const otherDepartmentActor = {
  ...departmentActor,
  id: 'other-department-user',
  departmentId: 'dept-2',
};

const studentActor = {
  id: studentId,
  role: RoleName.STUDENT,
  departmentId: null,
};

const decisionRecord = {
  id: 'decision-1',
  caseId,
  authorityId: departmentActor.id,
  authorityLevel: AuthorityLevel.DEPARTMENT,
  outcome: DecisionOutcome.RESOLVED,
  description: 'The appeal was reviewed and resolved.',
  recommendation: null,
  decisionDate: new Date('2026-12-16T10:00:00.000Z'),
};

function baseCase(overrides: Record<string, unknown> = {}) {
  return {
    id: caseId,
    caseNumber,
    title: caseTitle,
    studentId,
    departmentId,
    currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    currentLevel: CaseStage.DEPARTMENT,
    decisions: [] as Array<{ id: string; outcome: DecisionOutcome }>,
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('recordDecision', () => {
  it('rejects an actor who is not in the Department', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());

    await expect(
      decisionService.recordDecision(studentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(txMock.decision.create).not.toHaveBeenCalled();
  });

  it('rejects a Department actor from another department', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());

    await expect(
      decisionService.recordDecision(otherDepartmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('returns 404 when the case does not exist', async () => {
    txMock.case.findUnique.mockResolvedValue(null);

    await expect(
      decisionService.recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CASE_NOT_FOUND' });
  });

  it('rejects a case that is not at the Department stage', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({ currentLevel: CaseStage.COLLEGE, currentStatus: CaseStatus.ESCALATED_TO_COLLEGE }),
    );

    await expect(
      decisionService.recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
  });

  it('rejects a second Department decision', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );

    await expect(
      decisionService.recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed again.',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DEPARTMENT_DECISION_ALREADY_RECORDED' });
  });

  it('rejects when another user already claimed the case for review', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      decisionService.recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

    expect(txMock.decision.create).not.toHaveBeenCalled();
  });

  it('records the decision, moves the case into review, and logs history', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.decision.create.mockResolvedValue(decisionRecord);

    const result = await decisionService.recordDecision(departmentActor, caseId, {
      outcome: DecisionOutcome.RESOLVED,
      description: '  The appeal was reviewed and resolved.  ',
      recommendation: '  Approve the grade correction.  ',
    });

    expect(result).toEqual(decisionRecord);
    expect(txMock.decision.create).toHaveBeenCalledWith({
      data: {
        caseId,
        authorityId: departmentActor.id,
        authorityLevel: AuthorityLevel.DEPARTMENT,
        outcome: DecisionOutcome.RESOLVED,
        description: '  The appeal was reviewed and resolved.  ',
        recommendation: '  Approve the grade correction.  ',
      },
    });
    expect(txMock.case.updateMany).toHaveBeenCalledWith({
      where: {
        id: caseId,
        currentLevel: CaseStage.DEPARTMENT,
        currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
      },
      data: { currentStatus: CaseStatus.DEPARTMENT_REVIEW },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: departmentActor.id,
        activityDescription: 'Department decision recorded.',
        previousStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
        newStatus: CaseStatus.DEPARTMENT_REVIEW,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Department decision recorded',
        message: expect.stringContaining(caseNumber),
      },
    });
  });
});

describe('closeCase', () => {
  it('requires a resolved Department decision', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(decisionService.closeCase(departmentActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'DECISION_REQUIRED',
    });

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
  });

  it('closes the case, logs history, and notifies the student', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );
    txMock.case.updateMany.mockResolvedValue({ count: 1 });

    const result = await decisionService.closeCase(departmentActor, caseId);

    expect(result.case).toMatchObject({
      id: caseId,
      caseNumber,
      currentStatus: CaseStatus.RESOLVED_CLOSED,
      currentLevel: CaseStage.CLOSED,
    });
    expect(result.decisionId).toBe('decision-1');
    expect(txMock.case.updateMany).toHaveBeenCalledWith({
      where: {
        id: caseId,
        currentLevel: CaseStage.DEPARTMENT,
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
      },
      data: {
        currentStatus: CaseStatus.RESOLVED_CLOSED,
        currentLevel: CaseStage.CLOSED,
        closedAt: expect.any(Date),
      },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: departmentActor.id,
        activityDescription: 'Case resolved and closed by the Department.',
        previousStatus: CaseStatus.DEPARTMENT_REVIEW,
        newStatus: CaseStatus.RESOLVED_CLOSED,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case resolved and closed',
        message: expect.stringContaining(caseNumber),
      },
    });
  });

  it('rejects when the guarded transition does not affect the case', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(decisionService.closeCase(departmentActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
  });
});

describe('escalateToCollege', () => {
  it('requires an unresolved Department decision', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );

    await expect(
      decisionService.escalateToCollege(departmentActor, caseId, 'Needs College review'),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DECISION_REQUIRED' });

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
  });

  it('escalates only to College, logs history, and notifies the student', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.caseEscalation.create.mockResolvedValue({
      id: 'escalation-1',
      fromLevel: AuthorityLevel.DEPARTMENT,
      toLevel: AuthorityLevel.COLLEGE,
      reason: 'Needs College review',
      escalationDate: new Date('2026-12-16T11:00:00.000Z'),
    });

    const result = await decisionService.escalateToCollege(
      departmentActor,
      caseId,
      'Needs College review',
    );

    expect(result.case).toMatchObject({
      id: caseId,
      caseNumber,
      currentStatus: CaseStatus.ESCALATED_TO_COLLEGE,
      currentLevel: CaseStage.COLLEGE,
    });
    expect(result.escalation).toMatchObject({
      fromLevel: AuthorityLevel.DEPARTMENT,
      toLevel: AuthorityLevel.COLLEGE,
      reason: 'Needs College review',
    });
    expect(txMock.case.updateMany).toHaveBeenCalledWith({
      where: {
        id: caseId,
        currentLevel: CaseStage.DEPARTMENT,
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
      },
      data: {
        currentStatus: CaseStatus.ESCALATED_TO_COLLEGE,
        currentLevel: CaseStage.COLLEGE,
      },
    });
    expect(txMock.caseEscalation.create).toHaveBeenCalledWith({
      data: {
        caseId,
        fromAuthorityId: departmentActor.id,
        toAuthorityId: null,
        fromLevel: AuthorityLevel.DEPARTMENT,
        toLevel: AuthorityLevel.COLLEGE,
        reason: 'Needs College review',
      },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: departmentActor.id,
        activityDescription: 'Case escalated from the Department to the College.',
        previousStatus: CaseStatus.DEPARTMENT_REVIEW,
        newStatus: CaseStatus.ESCALATED_TO_COLLEGE,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case escalated to College',
        message: expect.stringContaining(caseNumber),
      },
    });
  });
});
