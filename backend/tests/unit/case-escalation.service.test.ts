import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
} from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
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

import { escalateCase } from '../../src/services/decisions/case-escalation.service';
import {
  baseCase,
  caseId,
  caseNumber,
  departmentActor,
  escalatingAuthorities,
  hierarchyStages,
  nonAuthorityActors,
  otherDepartmentActor,
  presidentActor,
  studentId,
} from '../helpers/decision-fixtures';

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('escalateCase', () => {
  it('rejects an actor who cannot escalate', async () => {
    for (const actor of nonAuthorityActors) {
      await expect(
        escalateCase(actor, caseId, 'Needs higher review'),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    }

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a Department actor from another department', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(
      escalateCase(otherDepartmentActor, caseId, 'Needs College review'),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('requires an unresolved Department decision', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
      }),
    );

    await expect(
      escalateCase(departmentActor, caseId, 'Needs College review'),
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

    const result = await escalateCase(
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
        activityDescription: 'CASE_ESCALATED: Case escalated from the Department to the College.',
        previousStatus: CaseStatus.DEPARTMENT_REVIEW,
        newStatus: CaseStatus.ESCALATED_TO_COLLEGE,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case escalated',
        message: expect.stringContaining(caseNumber),
      },
    });
  });

  it('propagates notification failure so the transaction cannot return a successful escalation', async () => {
    const notificationError = new Error('Notification insert failed');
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
    txMock.notification.create.mockRejectedValue(notificationError);

    await expect(
      escalateCase(departmentActor, caseId, 'Needs College review'),
    ).rejects.toBe(notificationError);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(txMock.case.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.caseEscalation.create).toHaveBeenCalledTimes(1);
    expect(txMock.caseHistory.create).toHaveBeenCalledTimes(1);
    expect(txMock.notification.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a Department escalation on a case already beyond the Department', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentLevel: CaseStage.COLLEGE,
        currentStatus: CaseStatus.COLLEGE_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(
      escalateCase(departmentActor, caseId, 'Needs College review'),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

    expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
  });

  describe.each(escalatingAuthorities)('$label', (fixture) => {
    const next = fixture.next;

    it(`requires an unresolved ${fixture.label} decision before escalating`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'decision-1', outcome: DecisionOutcome.RESOLVED }],
        }),
      );

      await expect(
        escalateCase(fixture.actor, caseId, 'Forward for further review'),
      ).rejects.toMatchObject({ statusCode: 409, code: 'DECISION_REQUIRED' });

      expect(txMock.case.updateMany).not.toHaveBeenCalled();
      expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
    });

    it(`escalates only to the ${next.label} and preserves the workflow trail`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
        }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 1 });
      txMock.caseEscalation.create.mockResolvedValue({
        id: 'escalation-1',
        fromLevel: fixture.level,
        toLevel: next.level,
        reason: 'Forward for further review',
        escalationDate: new Date('2026-12-16T12:00:00.000Z'),
      });

      const result = await escalateCase(
        fixture.actor,
        caseId,
        'Forward for further review',
      );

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
        currentStatus: next.status,
        currentLevel: next.stage,
      });
      expect(result.escalation).toMatchObject({
        fromLevel: fixture.level,
        toLevel: next.level,
        reason: 'Forward for further review',
      });
      expect(txMock.case.updateMany).toHaveBeenCalledWith({
        where: {
          id: caseId,
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
        },
        data: {
          currentStatus: next.status,
          currentLevel: next.stage,
        },
      });
      expect(txMock.caseEscalation.create).toHaveBeenCalledWith({
        data: {
          caseId,
          fromAuthorityId: fixture.actor.id,
          toAuthorityId: null,
          fromLevel: fixture.level,
          toLevel: next.level,
          reason: 'Forward for further review',
        },
      });
      expect(txMock.caseHistory.create).toHaveBeenCalledWith({
        data: {
          caseId,
          userId: fixture.actor.id,
          activityDescription: `CASE_ESCALATED: Case escalated from the ${fixture.label} to the ${next.label}.`,
          previousStatus: fixture.reviewStatus,
          newStatus: next.status,
        },
      });
      expect(txMock.notification.create).toHaveBeenCalledWith({
        data: {
          userId: studentId,
          caseId,
          title: 'Case escalated',
          message: expect.stringContaining(caseNumber),
        },
      });
    });

    it(`rejects a ${fixture.label} escalation from any other stage`, async () => {
      for (const other of hierarchyStages) {
        if (other.stage === fixture.stage) {
          continue;
        }

        txMock.case.findUnique.mockResolvedValue(
          baseCase({
            currentLevel: other.stage,
            currentStatus: other.status,
            decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
          }),
        );

        await expect(
          escalateCase(fixture.actor, caseId, 'Out-of-stage escalation'),
        ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
      }

      expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
    });

    it(`rejects when the guarded ${fixture.label} escalation does not affect the case`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
        }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        escalateCase(fixture.actor, caseId, 'Concurrent escalation'),
      ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

      expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
      expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    });
  });

  it('does not allow the President to escalate beyond the final university-level stage', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentLevel: CaseStage.PRESIDENT,
        currentStatus: CaseStatus.PRESIDENT_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(
      escalateCase(presidentActor, caseId, 'Attempted escalation beyond President'),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
    expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
  });
});
