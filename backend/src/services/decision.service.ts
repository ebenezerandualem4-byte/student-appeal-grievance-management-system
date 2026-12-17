import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  RoleName,
} from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import type { CreateDecisionInput } from '../validators/decision.validator';

type DepartmentCaseRecord = {
  id: string;
  caseNumber: string;
  title: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
  decisions: Array<{ id: string; outcome: DecisionOutcome }>;
};

export interface ClosedCaseResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
    closedAt: Date;
  };
  decisionId: string;
}

export interface EscalatedCaseResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
  };
  escalation: {
    id: string;
    fromLevel: AuthorityLevel;
    toLevel: AuthorityLevel;
    reason: string;
    escalationDate: Date;
  };
}

function assertDepartmentAuthority(
  actor: AuthenticatedUser,
  caseRecord: DepartmentCaseRecord,
): void {
  if (
    actor.role !== RoleName.DEPARTMENT ||
    !actor.departmentId ||
    actor.departmentId !== caseRecord.departmentId
  ) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to act on this case.');
  }
}

function assertActiveDepartmentCase(caseRecord: DepartmentCaseRecord): void {
  if (caseRecord.currentLevel !== CaseStage.DEPARTMENT) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      'This case is not currently assigned to the Department.',
    );
  }

  if (
    caseRecord.currentStatus !== CaseStatus.FORWARDED_TO_DEPARTMENT &&
    caseRecord.currentStatus !== CaseStatus.DEPARTMENT_REVIEW
  ) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot act on the case while it is in status ${caseRecord.currentStatus}.`,
    );
  }
}

function findDepartmentDecision(
  caseRecord: DepartmentCaseRecord,
  outcome: DecisionOutcome,
): { id: string; outcome: DecisionOutcome } | undefined {
  return caseRecord.decisions.find((decision) => decision.outcome === outcome);
}

async function notifyStudent(
  tx: Prisma.TransactionClient,
  params: { studentId: string; caseId: string; title: string; message: string },
): Promise<void> {
  await tx.notification.create({
    data: {
      userId: params.studentId,
      caseId: params.caseId,
      title: params.title,
      message: params.message,
    },
  });
}

export const decisionService = {
  async recordDecision(
    actor: AuthenticatedUser,
    caseId: string,
    input: CreateDecisionInput,
  ) {
    return prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          studentId: true,
          departmentId: true,
          currentStatus: true,
          currentLevel: true,
          decisions: {
            where: { authorityLevel: AuthorityLevel.DEPARTMENT },
            select: { id: true, outcome: true },
          },
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      assertDepartmentAuthority(actor, caseRecord);
      assertActiveDepartmentCase(caseRecord);

      if (caseRecord.decisions.length > 0) {
        throw new ApiError(
          409,
          'DEPARTMENT_DECISION_ALREADY_RECORDED',
          'The Department has already recorded a decision for this case.',
        );
      }

      if (caseRecord.currentStatus === CaseStatus.FORWARDED_TO_DEPARTMENT) {
        const claimed = await tx.case.updateMany({
          where: {
            id: caseId,
            currentLevel: CaseStage.DEPARTMENT,
            currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
          },
          data: { currentStatus: CaseStatus.DEPARTMENT_REVIEW },
        });

        if (claimed.count !== 1) {
          throw new ApiError(
            409,
            'INVALID_STATE_TRANSITION',
            'The case has already moved into Department review.',
          );
        }
      }

      const decision = await tx.decision.create({
        data: {
          caseId,
          authorityId: actor.id,
          authorityLevel: AuthorityLevel.DEPARTMENT,
          outcome: input.outcome,
          description: input.description,
          recommendation: input.recommendation ?? null,
        },
      });

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: 'Department decision recorded.',
          previousStatus: caseRecord.currentStatus,
          newStatus: CaseStatus.DEPARTMENT_REVIEW,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: 'Department decision recorded',
        message: `A decision has been recorded by the Department for your case ${caseRecord.caseNumber} (${caseRecord.title}).`,
      });

      return decision;
    }, { timeout: 15000 });
  },

  async closeCase(actor: AuthenticatedUser, caseId: string): Promise<ClosedCaseResult> {
    return prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          studentId: true,
          departmentId: true,
          currentStatus: true,
          currentLevel: true,
          decisions: {
            where: { authorityLevel: AuthorityLevel.DEPARTMENT },
            select: { id: true, outcome: true },
          },
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      assertDepartmentAuthority(actor, caseRecord);
      assertActiveDepartmentCase(caseRecord);

      const decision = findDepartmentDecision(caseRecord, DecisionOutcome.RESOLVED);
      if (!decision) {
        throw new ApiError(
          409,
          'DECISION_REQUIRED',
          'A resolved Department decision is required before closing the case.',
        );
      }

      const closedAt = new Date();
      const transition = await tx.case.updateMany({
        where: {
          id: caseId,
          currentLevel: CaseStage.DEPARTMENT,
          currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        },
        data: {
          currentStatus: CaseStatus.RESOLVED_CLOSED,
          currentLevel: CaseStage.CLOSED,
          closedAt,
        },
      });

      if (transition.count !== 1) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          'The case has already been closed or is no longer at the Department.',
        );
      }

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: 'Case resolved and closed by the Department.',
          previousStatus: CaseStatus.DEPARTMENT_REVIEW,
          newStatus: CaseStatus.RESOLVED_CLOSED,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: 'Case resolved and closed',
        message: `Your case ${caseRecord.caseNumber} (${caseRecord.title}) has been resolved and closed by the Department.`,
      });

      return {
        case: {
          id: caseRecord.id,
          caseNumber: caseRecord.caseNumber,
          currentStatus: CaseStatus.RESOLVED_CLOSED,
          currentLevel: CaseStage.CLOSED,
          closedAt,
        },
        decisionId: decision.id,
      };
    }, { timeout: 15000 });
  },

  async escalateToCollege(
    actor: AuthenticatedUser,
    caseId: string,
    reason: string,
  ): Promise<EscalatedCaseResult> {
    return prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          studentId: true,
          departmentId: true,
          currentStatus: true,
          currentLevel: true,
          decisions: {
            where: { authorityLevel: AuthorityLevel.DEPARTMENT },
            select: { id: true, outcome: true },
          },
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      assertDepartmentAuthority(actor, caseRecord);
      assertActiveDepartmentCase(caseRecord);

      const decision = findDepartmentDecision(caseRecord, DecisionOutcome.UNRESOLVED_ESCALATE);
      if (!decision) {
        throw new ApiError(
          409,
          'DECISION_REQUIRED',
          'An unresolved Department decision is required before escalating the case.',
        );
      }

      const transition = await tx.case.updateMany({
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

      if (transition.count !== 1) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          'The case has already been escalated or is no longer at the Department.',
        );
      }

      const escalation = await tx.caseEscalation.create({
        data: {
          caseId,
          fromAuthorityId: actor.id,
          toAuthorityId: null,
          fromLevel: AuthorityLevel.DEPARTMENT,
          toLevel: AuthorityLevel.COLLEGE,
          reason,
        },
      });

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: 'Case escalated from the Department to the College.',
          previousStatus: CaseStatus.DEPARTMENT_REVIEW,
          newStatus: CaseStatus.ESCALATED_TO_COLLEGE,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: 'Case escalated to College',
        message: `Your case ${caseRecord.caseNumber} (${caseRecord.title}) has been escalated to the College for further review.`,
      });

      return {
        case: {
          id: caseRecord.id,
          caseNumber: caseRecord.caseNumber,
          currentStatus: CaseStatus.ESCALATED_TO_COLLEGE,
          currentLevel: CaseStage.COLLEGE,
        },
        escalation: {
          id: escalation.id,
          fromLevel: AuthorityLevel.DEPARTMENT,
          toLevel: AuthorityLevel.COLLEGE,
          reason: escalation.reason,
          escalationDate: escalation.escalationDate,
        },
      };
    }, { timeout: 15000 });
  },
};
