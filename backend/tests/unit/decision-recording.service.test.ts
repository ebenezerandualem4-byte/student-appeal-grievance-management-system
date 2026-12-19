import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthorityLevel, CaseStage, CaseStatus, DecisionOutcome } from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    decision: { create: vi.fn() },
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

import { recordDecision } from '../../src/services/decisions/decision-recording.service';
import {
  baseCase,
  caseId,
  caseNumber,
  decisionRecord,
  departmentActor,
  hierarchyStages,
  nonAuthorityActors,
  otherDepartmentActor,
  studentId,
  upperAuthorities,
} from '../helpers/decision-fixtures';

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('recordDecision', () => {
  it('rejects an actor who is not a decision-making authority', async () => {
    for (const actor of nonAuthorityActors) {
      await expect(
        recordDecision(actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Reviewed.',
        }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    }

    expect(txMock.decision.create).not.toHaveBeenCalled();
  });

  it('rejects a Department actor from another department', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());

    await expect(
      recordDecision(otherDepartmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('rejects a Department actor without a linked department', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());

    await expect(
      recordDecision({ ...departmentActor, departmentId: null }, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('returns 404 when the case does not exist', async () => {
    txMock.case.findUnique.mockResolvedValue(null);

    await expect(
      recordDecision(departmentActor, caseId, {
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
      recordDecision(departmentActor, caseId, {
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
      recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed again.',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DEPARTMENT_DECISION_ALREADY_RECORDED' });
  });

  it('rejects when another user already claimed the case for review', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      recordDecision(departmentActor, caseId, {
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

    const result = await recordDecision(departmentActor, caseId, {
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
        activityDescription: 'DECISION_RECORDED: Department decision recorded.',
        previousStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
        newStatus: CaseStatus.DEPARTMENT_REVIEW,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Decision recorded',
        message: expect.stringContaining(caseNumber),
      },
    });
  });

  it('propagates notification failure so the transaction cannot return a successful decision', async () => {
    const notificationError = new Error('Notification insert failed');
    txMock.case.findUnique.mockResolvedValue(baseCase());
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.decision.create.mockResolvedValue(decisionRecord);
    txMock.notification.create.mockRejectedValue(notificationError);

    await expect(
      recordDecision(departmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toBe(notificationError);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(txMock.case.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.decision.create).toHaveBeenCalledTimes(1);
    expect(txMock.caseHistory.create).toHaveBeenCalledTimes(1);
    expect(txMock.notification.create).toHaveBeenCalledTimes(1);
  });

  describe.each(upperAuthorities)('$label', (fixture) => {
    it(`records the ${fixture.label} decision at the correct authority level`, async () => {
      const record = {
        ...decisionRecord,
        id: `${fixture.level.toLowerCase()}-decision`,
        authorityId: fixture.actor.id,
        authorityLevel: fixture.level,
      };
      txMock.case.findUnique.mockResolvedValue(
        baseCase({ currentLevel: fixture.stage, currentStatus: fixture.entryStatus }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 1 });
      txMock.decision.create.mockResolvedValue(record);

      const result = await recordDecision(fixture.actor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed on appeal.',
        recommendation: 'Uphold the appeal.',
      });

      expect(result).toEqual(record);
      expect(txMock.case.findUnique).toHaveBeenCalledWith({
        where: { id: caseId },
        select: expect.objectContaining({
          decisions: {
            where: { authorityLevel: fixture.level },
            select: { id: true, outcome: true },
          },
        }),
      });
      expect(txMock.case.updateMany).toHaveBeenCalledWith({
        where: {
          id: caseId,
          currentLevel: fixture.stage,
          currentStatus: fixture.entryStatus,
        },
        data: { currentStatus: fixture.reviewStatus },
      });
      expect(txMock.decision.create).toHaveBeenCalledWith({
        data: {
          caseId,
          authorityId: fixture.actor.id,
          authorityLevel: fixture.level,
          outcome: DecisionOutcome.RESOLVED,
          description: 'Reviewed on appeal.',
          recommendation: 'Uphold the appeal.',
        },
      });
      expect(txMock.caseHistory.create).toHaveBeenCalledWith({
        data: {
          caseId,
          userId: fixture.actor.id,
          activityDescription: `DECISION_RECORDED: ${fixture.label} decision recorded.`,
          previousStatus: fixture.entryStatus,
          newStatus: fixture.reviewStatus,
        },
      });
      expect(txMock.notification.create).toHaveBeenCalledWith({
        data: {
          userId: studentId,
          caseId,
          title: 'Decision recorded',
          message: expect.stringContaining(caseNumber),
        },
      });
    });

    if (fixture.next) {
      it(`records an UNRESOLVED_ESCALATE decision for the ${fixture.label}`, async () => {
        const record = {
          ...decisionRecord,
          authorityId: fixture.actor.id,
          authorityLevel: fixture.level,
          outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
        };
        txMock.case.findUnique.mockResolvedValue(
          baseCase({ currentLevel: fixture.stage, currentStatus: fixture.entryStatus }),
        );
        txMock.case.updateMany.mockResolvedValue({ count: 1 });
        txMock.decision.create.mockResolvedValue(record);

        await recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
          description: 'Unresolved; forward to the next authority.',
        });

        expect(txMock.decision.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            authorityId: fixture.actor.id,
            authorityLevel: fixture.level,
            outcome: DecisionOutcome.UNRESOLVED_ESCALATE,
          }),
        });
      });
    } else {
      it(`rejects non-final outcomes for the ${fixture.label}`, async () => {
        txMock.case.findUnique.mockResolvedValue(
          baseCase({ currentLevel: fixture.stage, currentStatus: fixture.entryStatus }),
        );

        for (const outcome of [
          DecisionOutcome.UNRESOLVED_ESCALATE,
          DecisionOutcome.REFER_TO_COURT,
        ]) {
          await expect(
            recordDecision(fixture.actor, caseId, {
              outcome,
              description: 'Not allowed for the President.',
            }),
          ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_DECISION_OUTCOME' });
        }

        expect(txMock.decision.create).not.toHaveBeenCalled();
        expect(txMock.case.updateMany).not.toHaveBeenCalled();
        expect(txMock.caseHistory.create).not.toHaveBeenCalled();
        expect(txMock.notification.create).not.toHaveBeenCalled();
      });
    }

    it(`rejects a duplicate ${fixture.label} decision`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: fixture.stage,
          currentStatus: fixture.reviewStatus,
          decisions: [{ id: 'existing-decision', outcome: DecisionOutcome.RESOLVED }],
        }),
      );

      await expect(
        recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Second decision attempt.',
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: `${fixture.level}_DECISION_ALREADY_RECORDED`,
      });

      expect(txMock.decision.create).not.toHaveBeenCalled();
      expect(txMock.caseHistory.create).not.toHaveBeenCalled();
      expect(txMock.notification.create).not.toHaveBeenCalled();
    });

    it('does not create success history when decision persistence fails after review is claimed', async () => {
      const decisionError = new Error('Decision insert failed');
      txMock.case.findUnique.mockResolvedValue(baseCase());
      txMock.case.updateMany.mockResolvedValue({ count: 1 });
      txMock.decision.create.mockRejectedValue(decisionError);

      await expect(
        recordDecision(departmentActor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Reviewed.',
        }),
      ).rejects.toBe(decisionError);

      expect(txMock.caseHistory.create).not.toHaveBeenCalled();
      expect(txMock.notification.create).not.toHaveBeenCalled();
    });

    it(`rejects skipping or moving backward to any other stage`, async () => {
      for (const other of hierarchyStages) {
        if (other.stage === fixture.stage) {
          continue;
        }

        txMock.case.findUnique.mockResolvedValue(
          baseCase({ currentLevel: other.stage, currentStatus: other.status }),
        );

        await expect(
          recordDecision(fixture.actor, caseId, {
            outcome: DecisionOutcome.RESOLVED,
            description: 'Out-of-stage decision attempt.',
          }),
        ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
      }

      expect(txMock.decision.create).not.toHaveBeenCalled();
    });

    it(`rejects a case at the ${fixture.label} stage with an ineligible status`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({ currentLevel: fixture.stage, currentStatus: CaseStatus.RESOLVED_CLOSED }),
      );

      await expect(
        recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Closed case decision attempt.',
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
    });

    it(`rejects when another ${fixture.label} user already claimed the review`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({ currentLevel: fixture.stage, currentStatus: fixture.entryStatus }),
      );
      txMock.case.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Concurrent claim.',
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

      expect(txMock.decision.create).not.toHaveBeenCalled();
    });
  });
});
