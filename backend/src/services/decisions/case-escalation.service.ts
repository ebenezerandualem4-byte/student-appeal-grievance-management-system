import { DecisionOutcome } from '@prisma/client';
import type { AuthorityLevel, CaseStage, CaseStatus } from '@prisma/client';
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
import { CaseHistoryEventType, recordCaseHistory } from '../case-history.service';
import { NotificationEventType } from '../notification.service';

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

export async function escalateCase(
  actor: AuthenticatedUser,
  caseId: string,
  reason: string,
): Promise<EscalatedCaseResult> {
  const config = getAuthorityConfig(actor);
  const next = config.next;

  if (!next) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      `The ${config.label} cannot escalate a case further.`,
    );
  }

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

    const decision = findDecision(caseRecord, DecisionOutcome.UNRESOLVED_ESCALATE);
    if (!decision) {
      throw new ApiError(
        409,
        'DECISION_REQUIRED',
        `An unresolved ${config.label} decision is required before escalating the case.`,
      );
    }

    const transition = await tx.case.updateMany({
      where: {
        id: caseId,
        currentLevel: config.stage,
        currentStatus: config.reviewStatus,
      },
      data: {
        currentStatus: next.status,
        currentLevel: next.stage,
      },
    });

    if (transition.count !== 1) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        `The case has already been escalated or is no longer at the ${config.label}.`,
      );
    }

    const escalation = await tx.caseEscalation.create({
      data: {
        caseId,
        fromAuthorityId: actor.id,
        toAuthorityId: null,
        fromLevel: config.level,
        toLevel: next.level,
        reason,
      },
    });

    await recordCaseHistory({
      tx,
      caseId,
      actorId: actor.id,
      eventType: CaseHistoryEventType.CASE_ESCALATED,
      description: `Case escalated from the ${config.label} to the ${next.label}.`,
      previousStatus: config.reviewStatus,
      newStatus: next.status,
    });

    await notifyStudent(tx, {
      studentId: caseRecord.studentId,
      caseId,
      caseNumber: caseRecord.caseNumber,
      eventType: NotificationEventType.CASE_ESCALATED,
      authorityLabel: next.label,
    });

    return {
      case: {
        id: caseRecord.id,
        caseNumber: caseRecord.caseNumber,
        currentStatus: next.status,
        currentLevel: next.stage,
      },
      escalation: {
        id: escalation.id,
        fromLevel: config.level,
        toLevel: next.level,
        reason: escalation.reason,
        escalationDate: escalation.escalationDate,
      },
    };
  }, { timeout: 15000 });
}
