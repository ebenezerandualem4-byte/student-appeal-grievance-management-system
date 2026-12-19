import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseStage, CaseStatus, DecisionOutcome } from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    courtReferral: { findUnique: vi.fn() },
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

import { closeCase } from '../../src/services/decisions/case-closure.service';
import {
  adminActor,
  baseCase,
  caseId,
  caseNumber,
  departmentActor,
  hierarchyStages,
  nonAuthorityActors,
  otherDepartmentActor,
  presidentActor,
  studentId,
  upperAuthorities,
} from '../helpers/decision-fixtures';

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('closeCase', () => {
  it('rejects an actor who is not a decision-making authority', async () => {
    for (const actor of nonAuthorityActors) {
      await expect(closeCase(actor, caseId)).rejects.toMatchObject({
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a Department actor from another department', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );

    await expect(closeCase(otherDepartmentActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('requires a resolved Department decision', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(closeCase(departmentActor, caseId)).rejects.toMatchObject({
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

    const result = await closeCase(departmentActor, caseId);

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
        activityDescription: 'CASE_CLOSED: Case resolved and closed by the Department.',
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

  it('propagates notification failure so the transaction cannot return a successful closure', async () => {
    const notificationError = new Error('Notification insert failed');
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.notification.create.mockRejectedValue(notificationError);

    await expect(closeCase(departmentActor, caseId)).rejects.toBe(notificationError);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(txMock.case.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.caseHistory.create).toHaveBeenCalledTimes(1);
    expect(txMock.notification.create).toHaveBeenCalledTimes(1);
  });

  it('rejects when the guarded transition does not affect the case', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(closeCase(departmentActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
    expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    expect(txMock.notification.create).not.toHaveBeenCalled();
  });

  describe.each(upperAuthorities)('$label', (fixture) => {
    it(`requires a resolved ${fixture.label} decision before closing`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({ currentLevel: fixture.stage, currentStatus: fixture.reviewStatus }),
      );

      await expect(closeCase(fixture.actor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'DECISION_REQUIRED',
      });

      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
        }),
      );

      await expect(closeCase(fixture.actor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'DECISION_REQUIRED',
      });

      expect(txMock.case.updateMany).not.toHaveBeenCalled();
    });

    it(`closes the case after a resolved ${fixture.label} decision`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: `${fixture.level}-decision`, outcome: DecisionOutcome.RESOLVED }],
        }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 1 });

      const result = await closeCase(fixture.actor, caseId);

      expect(txMock.case.findUnique).toHaveBeenCalledWith({
        where: { id: caseId },
        select: expect.objectContaining({
          decisions: {
            where: { authorityLevel: fixture.level },
            select: { id: true, outcome: true },
          },
        }),
      });
      expect(result.case).toMatchObject({
        id: caseId,
        caseNumber,
        currentStatus: CaseStatus.RESOLVED_CLOSED,
        currentLevel: CaseStage.CLOSED,
      });
      expect(result.decisionId).toBe(`${fixture.level}-decision`);
      expect(txMock.case.updateMany).toHaveBeenCalledWith({
        where: {
          id: caseId,
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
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
          userId: fixture.actor.id,
          activityDescription: `CASE_CLOSED: Case resolved and closed by the ${fixture.label}.`,
          previousStatus: fixture.reviewStatus,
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

    it(`rejects closing when the case is not at the ${fixture.label} stage`, async () => {
      const currentIndex = hierarchyStages.findIndex((item) => item.stage === fixture.stage);
      const previous = hierarchyStages[currentIndex - 1];

      if (!previous) {
        throw new Error(`Missing previous hierarchy stage for ${fixture.label}`);
      }

      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: previous.stage,
          currentStatus: previous.status,
          decisions: [{ id: 'previous-decision', outcome: DecisionOutcome.RESOLVED }],
        }),
      );

      await expect(closeCase(fixture.actor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'INVALID_STATE_TRANSITION',
      });
      expect(txMock.case.updateMany).not.toHaveBeenCalled();
    });

    it(`rejects when the guarded ${fixture.label} closure does not affect the case`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
        }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 0 });

      await expect(closeCase(fixture.actor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'INVALID_STATE_TRANSITION',
      });
      expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    });
  });

  describe('Court-referred case closure', () => {
    it('rejects closing a REFERRED_TO_COURT case before a Court outcome is recorded', async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: CaseStage.COURT,
          currentStatus: CaseStatus.REFERRED_TO_COURT,
        }),
      );

      await expect(closeCase(presidentActor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'COURT_OUTCOME_REQUIRED',
      });
      expect(txMock.case.updateMany).not.toHaveBeenCalled();
    });

    it('allows President to explicitly close a COURT_OUTCOME_RECORDED case and blocks System Admin', async () => {
      await expect(closeCase(adminActor, caseId)).rejects.toMatchObject({
        statusCode: 403,
        code: 'FORBIDDEN',
      });

      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: CaseStage.COURT,
          currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
        }),
      );
      txMock.courtReferral.findUnique.mockResolvedValue({
        id: 'referral-1',
        courtOutcome: 'Court upheld appeal.',
      });
      txMock.case.updateMany.mockResolvedValue({ count: 1 });
      txMock.caseHistory.create.mockResolvedValue({});
      txMock.notification.create.mockResolvedValue({});

      const result = await closeCase(presidentActor, caseId);

      expect(result.decisionId).toBeNull();
      expect(result.case).toMatchObject({
        id: caseId,
        caseNumber,
        currentStatus: CaseStatus.RESOLVED_CLOSED,
        currentLevel: CaseStage.CLOSED,
      });
      expect(txMock.caseHistory.create).toHaveBeenCalledWith({
        data: {
          caseId,
          userId: presidentActor.id,
          activityDescription: 'Case closed by the President after external Court outcome.',
          previousStatus: CaseStatus.COURT_OUTCOME_RECORDED,
          newStatus: CaseStatus.RESOLVED_CLOSED,
        },
      });
    });
  });
});
