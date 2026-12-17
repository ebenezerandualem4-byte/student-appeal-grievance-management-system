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

type AuthorityCaseRecord = {
  id: string;
  caseNumber: string;
  title: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
  decisions: Array<{ id: string; outcome: DecisionOutcome }>;
};

interface AuthorityConfig {
  role: RoleName;
  level: AuthorityLevel;
  stage: CaseStage;
  label: string;
  entryStatus: CaseStatus;
  reviewStatus: CaseStatus;
  allowedOutcomes: readonly DecisionOutcome[];
  next?: {
    level: AuthorityLevel;
    stage: CaseStage;
    status: CaseStatus;
    label: string;
  };
}

/**
 * Internal university appeal hierarchy (SRS BR-07, SDD 4.5):
 * Department -> College -> Academic Vice President -> President.
 * Each authority may only act while the case is at its own stage, and only
 * one decision per authority level is allowed. The President records the
 * final university-level decision; no internal escalation exists beyond it.
 */
const AUTHORITY_CONFIGS: readonly AuthorityConfig[] = [
  {
    role: RoleName.DEPARTMENT,
    level: AuthorityLevel.DEPARTMENT,
    stage: CaseStage.DEPARTMENT,
    label: 'Department',
    entryStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    reviewStatus: CaseStatus.DEPARTMENT_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.COLLEGE,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.ESCALATED_TO_COLLEGE,
      label: 'College',
    },
  },
  {
    role: RoleName.COLLEGE,
    level: AuthorityLevel.COLLEGE,
    stage: CaseStage.COLLEGE,
    label: 'College',
    entryStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    reviewStatus: CaseStatus.COLLEGE_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      label: 'Academic Vice President',
    },
  },
  {
    role: RoleName.ACADEMIC_VICE_PRESIDENT,
    level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
    stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
    label: 'Academic Vice President',
    entryStatus: CaseStatus.ESCALATED_TO_AVP,
    reviewStatus: CaseStatus.AVP_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE],
    next: {
      level: AuthorityLevel.PRESIDENT,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      label: 'President',
    },
  },
  {
    role: RoleName.PRESIDENT,
    level: AuthorityLevel.PRESIDENT,
    stage: CaseStage.PRESIDENT,
    label: 'President',
    entryStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
    reviewStatus: CaseStatus.PRESIDENT_REVIEW,
    allowedOutcomes: [DecisionOutcome.RESOLVED],
  },
];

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

function getAuthorityConfig(actor: AuthenticatedUser): AuthorityConfig {
  const config = AUTHORITY_CONFIGS.find((candidate) => candidate.role === actor.role);
  if (!config) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to act on this case.');
  }
  return config;
}

function assertDepartmentLink(actor: AuthenticatedUser, caseRecord: AuthorityCaseRecord): void {
  if (actor.role !== RoleName.DEPARTMENT) {
    return;
  }

  if (!actor.departmentId || actor.departmentId !== caseRecord.departmentId) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to act on this case.');
  }
}

function assertActiveAuthorityCase(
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

function findDecision(
  caseRecord: AuthorityCaseRecord,
  outcome: DecisionOutcome,
): { id: string; outcome: DecisionOutcome } | undefined {
  return caseRecord.decisions.find((decision) => decision.outcome === outcome);
}

function authorityCaseSelect(config: AuthorityConfig) {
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

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: `${config.label} decision recorded.`,
          previousStatus: caseRecord.currentStatus,
          newStatus: config.reviewStatus,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: `${config.label} decision recorded`,
        message: `A decision has been recorded by the ${config.label} for your case ${caseRecord.caseNumber} (${caseRecord.title}).`,
      });

      return decision;
    }, { timeout: 15000 });
  },

  async closeCase(actor: AuthenticatedUser, caseId: string): Promise<ClosedCaseResult> {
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
  },

  async escalateCase(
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

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: `Case escalated from the ${config.label} to the ${next.label}.`,
          previousStatus: config.reviewStatus,
          newStatus: next.status,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: `Case escalated to ${next.label}`,
        message: `Your case ${caseRecord.caseNumber} (${caseRecord.title}) has been escalated to the ${next.label} for further review.`,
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
  },
};
