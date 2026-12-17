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
import type { AuthenticatedUser } from '../../src/types/express';

const caseId = 'clx1234567890abcdefghij';
const departmentId = 'dept-1';
const studentId = 'student-user';
const caseNumber = 'DBU-COC-2026-0001';
const caseTitle = 'Grade appeal';

const departmentActor: AuthenticatedUser = {
  id: 'department-user',
  role: RoleName.DEPARTMENT,
  departmentId,
};

const otherDepartmentActor: AuthenticatedUser = {
  ...departmentActor,
  id: 'other-department-user',
  departmentId: 'dept-2',
};

const collegeActor: AuthenticatedUser = {
  id: 'college-user',
  role: RoleName.COLLEGE,
  departmentId: null,
};

const avpActor: AuthenticatedUser = {
  id: 'avp-user',
  role: RoleName.ACADEMIC_VICE_PRESIDENT,
  departmentId: null,
};

const presidentActor: AuthenticatedUser = {
  id: 'president-user',
  role: RoleName.PRESIDENT,
  departmentId: null,
};

const studentActor: AuthenticatedUser = {
  id: studentId,
  role: RoleName.STUDENT,
  departmentId: null,
};

const iacActor: AuthenticatedUser = {
  id: 'iac-user',
  role: RoleName.INITIAL_APPEAL_COMMITTEE,
  departmentId: null,
};

const adminActor: AuthenticatedUser = {
  id: 'admin-user',
  role: RoleName.SYSTEM_ADMIN,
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

interface AuthorityFixture {
  label: string;
  actor: AuthenticatedUser;
  level: AuthorityLevel;
  stage: CaseStage;
  entryStatus: CaseStatus;
  reviewStatus: CaseStatus;
  next?: {
    level: AuthorityLevel;
    stage: CaseStage;
    status: CaseStatus;
    label: string;
  };
}

const upperAuthorities: AuthorityFixture[] = [
  {
    label: 'College',
    actor: collegeActor,
    level: AuthorityLevel.COLLEGE,
    stage: CaseStage.COLLEGE,
    entryStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    reviewStatus: CaseStatus.COLLEGE_REVIEW,
    next: {
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      label: 'Academic Vice President',
    },
  },
  {
    label: 'Academic Vice President',
    actor: avpActor,
    level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
    stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
    entryStatus: CaseStatus.ESCALATED_TO_AVP,
    reviewStatus: CaseStatus.AVP_REVIEW,
    next: {
      level: AuthorityLevel.PRESIDENT,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      label: 'President',
    },
  },
  {
    label: 'President',
    actor: presidentActor,
    level: AuthorityLevel.PRESIDENT,
    stage: CaseStage.PRESIDENT,
    entryStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
    reviewStatus: CaseStatus.PRESIDENT_REVIEW,
  },
];

const escalatingAuthorities: Array<
  AuthorityFixture & {
    next: NonNullable<AuthorityFixture['next']>;
  }
> = upperAuthorities.filter(
  (fixture): fixture is AuthorityFixture & { next: NonNullable<AuthorityFixture['next']> } =>
    fixture.next !== undefined,
);

const hierarchyStages: Array<{ stage: CaseStage; status: CaseStatus }> = [
  { stage: CaseStage.DEPARTMENT, status: CaseStatus.DEPARTMENT_REVIEW },
  { stage: CaseStage.COLLEGE, status: CaseStatus.COLLEGE_REVIEW },
  { stage: CaseStage.ACADEMIC_VICE_PRESIDENT, status: CaseStatus.AVP_REVIEW },
  { stage: CaseStage.PRESIDENT, status: CaseStatus.PRESIDENT_REVIEW },
];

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
  it('rejects an actor who is not a decision-making authority', async () => {
    for (const actor of [studentActor, iacActor, adminActor]) {
      await expect(
        decisionService.recordDecision(actor, caseId, {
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
      decisionService.recordDecision(otherDepartmentActor, caseId, {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('rejects a Department actor without a linked department', async () => {
    txMock.case.findUnique.mockResolvedValue(baseCase());

    await expect(
      decisionService.recordDecision({ ...departmentActor, departmentId: null }, caseId, {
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

      const result = await decisionService.recordDecision(fixture.actor, caseId, {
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
          activityDescription: `${fixture.label} decision recorded.`,
          previousStatus: fixture.entryStatus,
          newStatus: fixture.reviewStatus,
        },
      });
      expect(txMock.notification.create).toHaveBeenCalledWith({
        data: {
          userId: studentId,
          caseId,
          title: `${fixture.label} decision recorded`,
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

        await decisionService.recordDecision(fixture.actor, caseId, {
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
            decisionService.recordDecision(fixture.actor, caseId, {
              outcome,
              description: 'Not allowed for the President.',
            }),
          ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_DECISION_OUTCOME' });
        }

        expect(txMock.decision.create).not.toHaveBeenCalled();
        expect(txMock.case.updateMany).not.toHaveBeenCalled();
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
        decisionService.recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Second decision attempt.',
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: `${fixture.level}_DECISION_ALREADY_RECORDED`,
      });

      expect(txMock.decision.create).not.toHaveBeenCalled();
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
          decisionService.recordDecision(fixture.actor, caseId, {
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
        decisionService.recordDecision(fixture.actor, caseId, {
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
        decisionService.recordDecision(fixture.actor, caseId, {
          outcome: DecisionOutcome.RESOLVED,
          description: 'Concurrent claim.',
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

      expect(txMock.decision.create).not.toHaveBeenCalled();
    });
  });
});

describe('closeCase', () => {
  it('rejects an actor who is not a decision-making authority', async () => {
    for (const actor of [studentActor, iacActor, adminActor]) {
      await expect(decisionService.closeCase(actor, caseId)).rejects.toMatchObject({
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

    await expect(decisionService.closeCase(otherDepartmentActor, caseId)).rejects.toMatchObject({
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

  describe.each(upperAuthorities)('$label', (fixture) => {
    it(`requires a resolved ${fixture.label} decision before closing`, async () => {
      txMock.case.findUnique.mockResolvedValue(
        baseCase({ currentLevel: fixture.stage, currentStatus: fixture.reviewStatus }),
      );

      await expect(decisionService.closeCase(fixture.actor, caseId)).rejects.toMatchObject({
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

      await expect(decisionService.closeCase(fixture.actor, caseId)).rejects.toMatchObject({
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

      const result = await decisionService.closeCase(fixture.actor, caseId);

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
          activityDescription: `Case resolved and closed by the ${fixture.label}.`,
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
      const previous = hierarchyStages[currentIndex - 1]!;

      txMock.case.findUnique.mockResolvedValue(
        baseCase({
          currentLevel: previous.stage,
          currentStatus: previous.status,
          decisions: [{ id: 'previous-decision', outcome: DecisionOutcome.RESOLVED }],
        }),
      );

      await expect(decisionService.closeCase(fixture.actor, caseId)).rejects.toMatchObject({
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

      await expect(decisionService.closeCase(fixture.actor, caseId)).rejects.toMatchObject({
        statusCode: 409,
        code: 'INVALID_STATE_TRANSITION',
      });
      expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    });
  });
});

describe('escalateCase', () => {
  it('rejects an actor who cannot escalate', async () => {
    for (const actor of [studentActor, iacActor, adminActor]) {
      await expect(
        decisionService.escalateCase(actor, caseId, 'Needs higher review'),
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
      decisionService.escalateCase(otherDepartmentActor, caseId, 'Needs College review'),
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
      decisionService.escalateCase(departmentActor, caseId, 'Needs College review'),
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

    const result = await decisionService.escalateCase(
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

  it('rejects a Department escalation on a case already beyond the Department', async () => {
    txMock.case.findUnique.mockResolvedValue(
      baseCase({
        currentLevel: CaseStage.COLLEGE,
        currentStatus: CaseStatus.COLLEGE_REVIEW,
        decisions: [{ id: 'decision-1', outcome: DecisionOutcome.UNRESOLVED_ESCALATE }],
      }),
    );

    await expect(
      decisionService.escalateCase(departmentActor, caseId, 'Needs College review'),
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
        decisionService.escalateCase(fixture.actor, caseId, 'Forward for further review'),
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

      const result = await decisionService.escalateCase(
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
          activityDescription: `Case escalated from the ${fixture.label} to the ${next.label}.`,
          previousStatus: fixture.reviewStatus,
          newStatus: next.status,
        },
      });
      expect(txMock.notification.create).toHaveBeenCalledWith({
        data: {
          userId: studentId,
          caseId,
          title: `Case escalated to ${next.label}`,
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
          decisionService.escalateCase(fixture.actor, caseId, 'Out-of-stage escalation'),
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
        decisionService.escalateCase(fixture.actor, caseId, 'Concurrent escalation'),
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
      decisionService.escalateCase(presidentActor, caseId, 'Attempted escalation beyond President'),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(txMock.case.updateMany).not.toHaveBeenCalled();
    expect(txMock.caseEscalation.create).not.toHaveBeenCalled();
  });
});
