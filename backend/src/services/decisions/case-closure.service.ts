import { CaseStage, CaseStatus, DecisionOutcome, RoleName } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { AuthenticatedUser } from '../../types/express';
import { ApiError } from '../../utils/apiError';
import type { AuthorityConfig } from './authority-hierarchy';
import {
  assertActiveAuthorityCase,
  assertDepartmentLink,
  authorityCaseSelect,
  findDecision,
  getAuthorityConfig,
  notifyStudent,
} from './decision-workflow.helpers';
import { NotificationEventType } from '../notification.service';
import { CaseHistoryEventType, recordCaseHistory } from '../case-history.service';

export interface ClosedCaseResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
    closedAt: Date;
  };
  decisionId: string | null;
}

async function closeCourtOutcomeCase(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  actor: AuthenticatedUser,
  caseRecord: {
    id: string;
    caseNumber: string;
    title: string;
    studentId: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
  },
  config: AuthorityConfig,
): Promise<ClosedCaseResult> {
  if (caseRecord.currentStatus === CaseStatus.REFERRED_TO_COURT) {
    throw new ApiError(
      409,
      'COURT_OUTCOME_REQUIRED',
      'A Court outcome must be recorded before closing a referred case.',
    );
  }

  if (caseRecord.currentStatus !== CaseStatus.COURT_OUTCOME_RECORDED) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot close the case while it is in status ${caseRecord.currentStatus}.`,
    );
  }

  const referral = await tx.courtReferral.findUnique({
    where: { caseId: caseRecord.id },
    select: { id: true, courtOutcome: true },
  });

  if (!referral?.courtOutcome) {
    throw new ApiError(
      409,
      'COURT_OUTCOME_REQUIRED',
      'A Court outcome must be recorded before closing a referred case.',
    );
  }

  const closedAt = new Date();
  const transition = await tx.case.updateMany({
    where: {
      id: caseRecord.id,
      currentLevel: CaseStage.COURT,
      currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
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
      'The case has already been closed or is no longer at the Court stage.',
    );
  }

  await tx.caseHistory.create({
    data: {
      caseId: caseRecord.id,
      userId: actor.id,
      activityDescription: `Case closed by the ${config.label} after external Court outcome.`,
      previousStatus: CaseStatus.COURT_OUTCOME_RECORDED,
      newStatus: CaseStatus.RESOLVED_CLOSED,
    },
  });

  await notifyStudent(tx, {
    studentId: caseRecord.studentId,
    caseId: caseRecord.id,
    caseNumber: caseRecord.caseNumber,
    eventType: NotificationEventType.CASE_CLOSED,
  });

  return {
    case: {
      id: caseRecord.id,
      caseNumber: caseRecord.caseNumber,
      currentStatus: CaseStatus.RESOLVED_CLOSED,
      currentLevel: CaseStage.CLOSED,
      closedAt,
    },
    decisionId: null,
  };
}

export async function closeCase(
  actor: AuthenticatedUser,
  caseId: string,
): Promise<ClosedCaseResult> {
  const config = getAuthorityConfig(actor);

  return prisma.$transaction(
    async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: authorityCaseSelect(config),
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      assertDepartmentLink(actor, caseRecord);

      if (actor.role === RoleName.PRESIDENT && caseRecord.currentLevel === CaseStage.COURT) {
        return closeCourtOutcomeCase(tx, actor, caseRecord, config);
      }

      assertActiveAuthorityCase(caseRecord, config);

      const decision = findDecision(caseRecord, DecisionOutcome.RESOLVED);
      if (!decision) {
        throw new ApiError(
          409,
          'DECISION_REQUIRED',
          `A resolved ${config.label} decision is required before closing the case.`,
        );
      }

      const closedAt = new Date();
      const transition = await tx.case.updateMany({
        where: {
          id: caseId,
          currentLevel: config.stage,
          currentStatus: config.reviewStatus,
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
          `The case has already been closed or is no longer at the ${config.label}.`,
        );
      }

      await recordCaseHistory({
        tx,
        caseId,
        actorId: actor.id,
        eventType: CaseHistoryEventType.CASE_CLOSED,
        description: `Case resolved and closed by the ${config.label}.`,
        previousStatus: config.reviewStatus,
        newStatus: CaseStatus.RESOLVED_CLOSED,
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        caseNumber: caseRecord.caseNumber,
        eventType: NotificationEventType.CASE_CLOSED,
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
    },
    { timeout: 15000 },
  );
}
