import { prisma } from '../../config/prisma';
import type { AuthenticatedUser } from '../../types/express';
import { ApiError } from '../../utils/apiError';
import type { CreateDecisionInput } from '../../validators/decision.validator';
import {
  assertActiveAuthorityCase,
  assertDepartmentLink,
  authorityCaseSelect,
  getAuthorityConfig,
  notifyStudent,
} from './decision-workflow.helpers';
import { CaseHistoryEventType, recordCaseHistory } from '../case-history.service';
import { NotificationEventType } from '../notification.service';

export async function recordDecision(
  actor: AuthenticatedUser,
  caseId: string,
  input: CreateDecisionInput,
) {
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

    if (caseRecord.decisions.length > 0) {
      throw new ApiError(
        409,
        `${config.level}_DECISION_ALREADY_RECORDED`,
        `The ${config.label} has already recorded a decision for this case.`,
      );
    }

    if (!config.allowedOutcomes.includes(input.outcome)) {
      throw new ApiError(
        400,
        'INVALID_DECISION_OUTCOME',
        config.next
          ? `The ${config.label} cannot record outcome ${input.outcome}.`
          : `The ${config.label} can only record a final RESOLVED decision. Court referrals are recorded separately.`,
      );
    }

    if (caseRecord.currentStatus === config.entryStatus) {
      const claimed = await tx.case.updateMany({
        where: {
          id: caseId,
          currentLevel: config.stage,
          currentStatus: config.entryStatus,
        },
        data: { currentStatus: config.reviewStatus },
      });

      if (claimed.count !== 1) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          `The case has already moved into ${config.label} review.`,
        );
      }
    }

    const decision = await tx.decision.create({
      data: {
        caseId,
        authorityId: actor.id,
        authorityLevel: config.level,
        outcome: input.outcome,
        description: input.description,
        recommendation: input.recommendation ?? null,
      },
    });

    await recordCaseHistory({
      tx,
      caseId,
      actorId: actor.id,
      eventType: CaseHistoryEventType.DECISION_RECORDED,
      description: `${config.label} decision recorded.`,
      previousStatus: caseRecord.currentStatus,
      newStatus: config.reviewStatus,
    });

    await notifyStudent(tx, {
      studentId: caseRecord.studentId,
      caseId,
      caseNumber: caseRecord.caseNumber,
      eventType: NotificationEventType.DECISION_RECORDED,
      authorityLabel: config.label,
    });

    return decision;
  }, { timeout: 15000 });
}
