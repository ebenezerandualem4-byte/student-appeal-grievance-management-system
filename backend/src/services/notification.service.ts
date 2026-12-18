import { notificationModel } from '../models/notification.model';
import type { Prisma } from '@prisma/client';

export enum NotificationEventType {
  CASE_SUBMITTED = 'CASE_SUBMITTED',
  CASE_UNDER_INVESTIGATION = 'CASE_UNDER_INVESTIGATION',
  CASE_FORWARDED = 'CASE_FORWARDED',
  CASE_STATUS_CHANGED = 'CASE_STATUS_CHANGED',
  DECISION_RECORDED = 'DECISION_RECORDED',
  CASE_ESCALATED = 'CASE_ESCALATED',
  CASE_CLOSED = 'CASE_CLOSED',
  CASE_REFERRED_TO_COURT = 'CASE_REFERRED_TO_COURT',
  COURT_OUTCOME_RECORDED = 'COURT_OUTCOME_RECORDED',
}

export interface NotificationTemplateParams {
  caseNumber: string;
  departmentName?: string;
  authorityLabel?: string;
  statusLabel?: string;
}

export function createNotificationTemplate(
  eventType: NotificationEventType,
  params: NotificationTemplateParams,
): { title: string; message: string } {
  switch (eventType) {
    case NotificationEventType.CASE_SUBMITTED:
      return {
        title: 'Case submitted',
        message: `Your case ${params.caseNumber} has been submitted for review.`,
      };
    case NotificationEventType.CASE_UNDER_INVESTIGATION:
      return {
        title: 'Case under investigation',
        message: `Your case ${params.caseNumber} is now under investigation.`,
      };
    case NotificationEventType.CASE_FORWARDED:
      return {
        title: 'Case forwarded',
        message: `Your case ${params.caseNumber} has been forwarded to ${params.departmentName ?? 'the appropriate department'} for review.`,
      };
    case NotificationEventType.CASE_STATUS_CHANGED:
      return {
        title: 'Case status changed',
        message: `Your case ${params.caseNumber} is now ${params.statusLabel ?? 'in review'}.`,
      };
    case NotificationEventType.DECISION_RECORDED:
      return {
        title: 'Decision recorded',
        message: `A decision has been recorded for your case ${params.caseNumber} by ${params.authorityLabel ?? 'the reviewing authority'}.`,
      };
    case NotificationEventType.CASE_ESCALATED:
      return {
        title: 'Case escalated',
        message: `Your case ${params.caseNumber} has been escalated to ${params.authorityLabel ?? 'the next authority'} for review.`,
      };
    case NotificationEventType.CASE_CLOSED:
      return {
        title: 'Case resolved and closed',
        message: `Your case ${params.caseNumber} has been resolved and closed.`,
      };
    case NotificationEventType.CASE_REFERRED_TO_COURT:
      return {
        title: 'Case referred to Court',
        message: `Your case ${params.caseNumber} has been referred to an external Court. View your case details for referral information.`,
      };
    case NotificationEventType.COURT_OUTCOME_RECORDED:
      return {
        title: 'Court outcome recorded',
        message: `An external Court outcome has been recorded for your case ${params.caseNumber}.`,
      };
  }
}

async function createWithOptionalTransaction(
  tx: Prisma.TransactionClient | undefined,
  data: {
    userId: string;
    caseId: string;
    title: string;
    message: string;
  },
): Promise<void> {
  if (tx) {
    await tx.notification.create({ data });
    return;
  }
  await notificationModel.create(data);
}

export const notificationService = {
  async createCaseEventNotification(params: {
    studentId: string;
    caseId: string;
    caseNumber: string;
    eventType: NotificationEventType;
    departmentName?: string;
    authorityLabel?: string;
    statusLabel?: string;
    tx?: Prisma.TransactionClient;
  }): Promise<void> {
    const template = createNotificationTemplate(params.eventType, {
      caseNumber: params.caseNumber,
      departmentName: params.departmentName,
      authorityLabel: params.authorityLabel,
      statusLabel: params.statusLabel,
    });
    await createWithOptionalTransaction(params.tx, {
      userId: params.studentId,
      caseId: params.caseId,
      ...template,
    });
  },

  async createCaseSubmittedNotification(params: {
    studentId: string;
    caseId: string;
    caseNumber: string;
    tx?: Prisma.TransactionClient;
  }): Promise<void> {
    try {
      const template = createNotificationTemplate(NotificationEventType.CASE_SUBMITTED, {
        caseNumber: params.caseNumber,
      });
      await createWithOptionalTransaction(params.tx, {
        userId: params.studentId,
        caseId: params.caseId,
        ...template,
      });
    } catch (error) {
      console.error(
        'Failed to create case submission notification:',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  },
};
