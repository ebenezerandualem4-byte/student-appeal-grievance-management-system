import { CaseStage, CaseStatus, DecisionOutcome } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { AuthenticatedUser } from '../../types/express';
import { ApiError } from '../../utils/apiError';
import {
  assertActiveAuthorityCase,
  assertDepartmentLink,
  authorityCaseSelect,
  findDecision,
  getAuthorityConfig,
  notifyStudent,
} from './decision-workflow.helpers';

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

export async function closeCase(
  actor: AuthenticatedUser,
  caseId: string,
): Promise<ClosedCaseResult> {
  const config = getAuthorityConfig(actor);

  return prisma.$transaction(async (tx) => {
    const caseRecord = await tx.case.findUnique({
      where: { id: caseId },
      select: authorityCaseSelect(config),
    });

    if (!caseRecord) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
    }

    assertDepartmentLink(actor, caseRecord);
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

    await tx.caseHistory.create({
      data: {
        caseId,
        userId: actor.id,
        activityDescription: `Case resolved and closed by the ${config.label}.`,
        previousStatus: config.reviewStatus,
        newStatus: CaseStatus.RESOLVED_CLOSED,
      },
    });

    await notifyStudent(tx, {
      studentId: caseRecord.studentId,
      caseId,
      title: 'Case resolved and closed',
      message: `Your case ${caseRecord.caseNumber} (${caseRecord.title}) has been resolved and closed by the ${config.label}.`,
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
}
