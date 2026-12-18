import { DecisionOutcome, RoleName } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../types/express';
import { ApiError } from '../../utils/apiError';
import type { AuthorityCaseRecord, AuthorityConfig } from './authority-hierarchy';
import { findAuthorityConfig } from './authority-hierarchy';
import {
  notificationService,
  NotificationEventType,
} from '../notification.service';

export function getAuthorityConfig(actor: AuthenticatedUser): AuthorityConfig {
  const config = findAuthorityConfig(actor.role);
  if (!config) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to act on this case.');
  }

  return config;
}

export function assertDepartmentLink(
  actor: AuthenticatedUser,
  caseRecord: AuthorityCaseRecord,
): void {
  if (actor.role !== RoleName.DEPARTMENT) {
    return;
  }

  if (!actor.departmentId || actor.departmentId !== caseRecord.departmentId) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to act on this case.');
  }
}

export function assertActiveAuthorityCase(
  caseRecord: AuthorityCaseRecord,
  config: AuthorityConfig,
): void {
  if (caseRecord.currentLevel !== config.stage) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      `This case is not currently assigned to the ${config.label}.`,
    );
  }

  if (
    caseRecord.currentStatus !== config.entryStatus &&
    caseRecord.currentStatus !== config.reviewStatus
  ) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot act on the case while it is in status ${caseRecord.currentStatus}.`,
    );
  }
}

export function findDecision(
  caseRecord: AuthorityCaseRecord,
  outcome: DecisionOutcome,
): { id: string; outcome: DecisionOutcome } | undefined {
  return caseRecord.decisions.find((decision) => decision.outcome === outcome);
}

export function authorityCaseSelect(config: AuthorityConfig) {
  return {
    id: true,
    caseNumber: true,
    title: true,
    studentId: true,
    departmentId: true,
    currentStatus: true,
    currentLevel: true,
    decisions: {
      where: { authorityLevel: config.level },
      select: { id: true, outcome: true },
    },
  } satisfies Prisma.CaseSelect;
}

export async function notifyStudent(
  tx: Prisma.TransactionClient,
  params: {
    studentId: string;
    caseId: string;
    caseNumber: string;
    eventType: NotificationEventType;
    authorityLabel?: string;
  },
): Promise<void> {
  await notificationService.createCaseEventNotification({
    studentId: params.studentId,
    caseId: params.caseId,
    caseNumber: params.caseNumber,
    eventType: params.eventType,
    authorityLabel: params.authorityLabel,
    tx,
  });
}
