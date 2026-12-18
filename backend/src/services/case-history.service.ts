import { CaseStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import { canReadCase } from './authorization.service';

export enum CaseHistoryEventType {
  CASE_SUBMITTED = 'CASE_SUBMITTED',
  CASE_STATUS_CHANGED = 'CASE_STATUS_CHANGED',
  INVESTIGATION_CREATED = 'INVESTIGATION_CREATED',
  INVESTIGATION_REPORT_CREATED = 'INVESTIGATION_REPORT_CREATED',
  INVESTIGATION_FORWARDED = 'INVESTIGATION_FORWARDED',
  DECISION_RECORDED = 'DECISION_RECORDED',
  DECISION_FORWARDED = 'DECISION_FORWARDED',
  CASE_ESCALATED = 'CASE_ESCALATED',
  DOCUMENT_UPLOADED = 'DOCUMENT_UPLOADED',
  COURT_REFERRED = 'COURT_REFERRED',
  COURT_OUTCOME_RECORDED = 'COURT_OUTCOME_RECORDED',
  CASE_CLOSED = 'CASE_CLOSED',
}

export interface RecordCaseHistoryInput {
  caseId: string;
  actorId: string;
  eventType: CaseHistoryEventType;
  description: string;
  previousStatus: CaseStatus | null;
  newStatus: CaseStatus;
  tx?: Prisma.TransactionClient;
}

const eventTypes = new Set<string>(Object.values(CaseHistoryEventType));

export function deriveCaseHistoryEventType(
  activityDescription: string,
): CaseHistoryEventType {
  const separator = activityDescription.indexOf(':');
  if (separator > 0) {
    const prefix = activityDescription.slice(0, separator);
    if (eventTypes.has(prefix)) {
      return prefix as CaseHistoryEventType;
    }
  }

  const description = activityDescription.toLowerCase();
  if (description.includes('submitted')) return CaseHistoryEventType.CASE_SUBMITTED;
  if (description.includes('investigation report created')) {
    return CaseHistoryEventType.INVESTIGATION_REPORT_CREATED;
  }
  if (description.includes('forwarded')) return CaseHistoryEventType.INVESTIGATION_FORWARDED;
  if (description.includes('decision recorded')) return CaseHistoryEventType.DECISION_RECORDED;
  if (description.includes('escalated')) return CaseHistoryEventType.CASE_ESCALATED;
  if (description.includes('report uploaded') || description.includes('document uploaded')) {
    return CaseHistoryEventType.DOCUMENT_UPLOADED;
  }
  if (description.includes('court outcome')) {
    return CaseHistoryEventType.COURT_OUTCOME_RECORDED;
  }
  if (
    description.includes('court referral') ||
    description.includes('referred to court') ||
    description.includes('referred to external court')
  ) {
    return CaseHistoryEventType.COURT_REFERRED;
  }
  if (description.includes('closed')) return CaseHistoryEventType.CASE_CLOSED;
  return CaseHistoryEventType.CASE_STATUS_CHANGED;
}

export async function recordCaseHistory(input: RecordCaseHistoryInput): Promise<void> {
  const client = input.tx ?? prisma;
  const description = input.description.trim().replace(/\s+/g, ' ');

  await client.caseHistory.create({
    data: {
      caseId: input.caseId,
      userId: input.actorId,
      activityDescription: `${input.eventType}: ${description}`,
      previousStatus: input.previousStatus,
      newStatus: input.newStatus,
    },
  });
}

export async function listCaseHistory(
  user: AuthenticatedUser,
  caseId: string,
  page: number,
  limit: number,
) {
  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      studentId: true,
      departmentId: true,
      currentStatus: true,
      currentLevel: true,
    },
  });

  if (!caseRecord) {
    throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
  }

  if (!(await canReadCase(user, caseRecord))) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.');
  }

  const where = { caseId };
  const [totalItems, records] = await prisma.$transaction([
    prisma.caseHistory.count({ where }),
    prisma.caseHistory.findMany({
      where,
      orderBy: [{ activityDate: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        caseId: true,
        userId: true,
        activityDescription: true,
        previousStatus: true,
        newStatus: true,
        activityDate: true,
        user: { select: { id: true, fullName: true } },
      },
    }),
  ]);

  return {
    events: records.map((record) => ({
      id: record.id,
      caseId: record.caseId,
      actor: {
        id: record.user.id,
        name: record.user.fullName,
      },
      eventType: deriveCaseHistoryEventType(record.activityDescription),
      activityDescription: record.activityDescription,
      previousStatus: record.previousStatus,
      newStatus: record.newStatus,
      activityDate: record.activityDate,
    })),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
}
