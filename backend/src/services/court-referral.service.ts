import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import { canReadCase } from './authorization.service';
import { notifyStudent } from './decisions/decision-workflow.helpers';

export type CourtReferralStatus = 'PENDING' | 'RECORDED';

export interface CourtReferralRecord {
  id: string;
  caseId: string;
  referredById: string;
  referralDate: Date;
  referralDetails: string;
  courtOutcome: string | null;
  outcomeDate: Date | null;
  referredBy: {
    id: string;
    fullName: string;
  };
  status: CourtReferralStatus;
}

export interface CourtReferralMutationResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
  };
  courtReferral: CourtReferralRecord;
}

const courtReferralSelect = {
  id: true,
  caseId: true,
  referredById: true,
  referralDate: true,
  referralDetails: true,
  courtOutcome: true,
  outcomeDate: true,
  referredBy: {
    select: {
      id: true,
      fullName: true,
    },
  },
} as const;

const PRESIDENT_REFERRABLE_STATUSES: readonly CaseStatus[] = [
  CaseStatus.ESCALATED_TO_PRESIDENT,
  CaseStatus.PRESIDENT_REVIEW,
];

function toCourtReferralRecord(referral: {
  id: string;
  caseId: string;
  referredById: string;
  referralDate: Date;
  referralDetails: string;
  courtOutcome: string | null;
  outcomeDate: Date | null;
  referredBy: { id: string; fullName: string };
}): CourtReferralRecord {
  return {
    ...referral,
    status: referral.courtOutcome ? 'RECORDED' : 'PENDING',
  };
}

/**
 * Records an external Court referral for an unresolved President-stage case
 * (SRS FR-26, BR-10). Distinct from internal university decisions.
 */
export async function referCaseToCourt(
  actor: AuthenticatedUser,
  caseId: string,
  referralDetails: string,
): Promise<CourtReferralMutationResult> {
  if (actor.role !== RoleName.PRESIDENT) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the President can refer a case to the Court.');
  }

  return prisma.$transaction(
    async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          studentId: true,
          currentStatus: true,
          currentLevel: true,
          courtReferral: { select: { id: true } },
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      if (caseRecord.courtReferral) {
        throw new ApiError(
          409,
          'COURT_REFERRAL_ALREADY_EXISTS',
          'A Court referral has already been recorded for this case.',
        );
      }

      if (
        caseRecord.currentLevel !== CaseStage.PRESIDENT ||
        !PRESIDENT_REFERRABLE_STATUSES.includes(caseRecord.currentStatus)
      ) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          'Only unresolved cases currently at the President stage can be referred to the Court.',
        );
      }

      const transition = await tx.case.updateMany({
        where: {
          id: caseId,
          currentLevel: CaseStage.PRESIDENT,
          currentStatus: caseRecord.currentStatus,
        },
        data: {
          currentStatus: CaseStatus.REFERRED_TO_COURT,
          currentLevel: CaseStage.COURT,
        },
      });

      if (transition.count !== 1) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          'The case is no longer available for Court referral at the President stage.',
        );
      }

      const referral = await tx.courtReferral.create({
        data: {
          caseId,
          referredById: actor.id,
          referralDetails,
        },
        select: courtReferralSelect,
      });

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: 'Case referred to external Court.',
          previousStatus: caseRecord.currentStatus,
          newStatus: CaseStatus.REFERRED_TO_COURT,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: 'Case referred to Court',
        message: `Your case ${caseRecord.caseNumber} (${caseRecord.title}) has been referred to an external Court. View your case details for referral information.`,
      });

      return {
        case: {
          id: caseRecord.id,
          caseNumber: caseRecord.caseNumber,
          currentStatus: CaseStatus.REFERRED_TO_COURT,
          currentLevel: CaseStage.COURT,
        },
        courtReferral: toCourtReferralRecord(referral),
      };
    },
    { timeout: 15000 },
  );
}

/**
 * Records an externally received Court outcome for a referred case
 * (SRS FR-27). Leaves the case at CaseStage.COURT until explicit closure.
 */
export async function recordCourtOutcome(
  actor: AuthenticatedUser,
  caseId: string,
  courtOutcome: string,
): Promise<CourtReferralMutationResult> {
  if (actor.role !== RoleName.PRESIDENT && actor.role !== RoleName.SYSTEM_ADMIN) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Only the President or System Administrator can record a Court outcome.',
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const caseRecord = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          studentId: true,
          currentStatus: true,
          currentLevel: true,
          courtReferral: { select: { id: true, courtOutcome: true } },
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
      }

      if (!caseRecord.courtReferral) {
        throw new ApiError(
          409,
          'COURT_REFERRAL_REQUIRED',
          'A Court referral must be recorded before capturing a Court outcome.',
        );
      }

      if (caseRecord.courtReferral.courtOutcome !== null) {
        throw new ApiError(
          409,
          'COURT_OUTCOME_ALREADY_RECORDED',
          'A Court outcome has already been recorded for this case.',
        );
      }

      if (
        caseRecord.currentLevel !== CaseStage.COURT ||
        caseRecord.currentStatus !== CaseStatus.REFERRED_TO_COURT
      ) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot record a Court outcome while the case is in status ${caseRecord.currentStatus}.`,
        );
      }

      const transition = await tx.case.updateMany({
        where: {
          id: caseId,
          currentLevel: CaseStage.COURT,
          currentStatus: CaseStatus.REFERRED_TO_COURT,
        },
        data: {
          currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
        },
      });

      if (transition.count !== 1) {
        throw new ApiError(
          409,
          'INVALID_STATE_TRANSITION',
          'The case is no longer awaiting a Court outcome.',
        );
      }

      const updatedReferral = await tx.courtReferral.update({
        where: { caseId },
        data: {
          courtOutcome,
          outcomeDate: new Date(),
        },
        select: courtReferralSelect,
      });

      await tx.caseHistory.create({
        data: {
          caseId,
          userId: actor.id,
          activityDescription: 'External Court outcome recorded.',
          previousStatus: CaseStatus.REFERRED_TO_COURT,
          newStatus: CaseStatus.COURT_OUTCOME_RECORDED,
        },
      });

      await notifyStudent(tx, {
        studentId: caseRecord.studentId,
        caseId,
        title: 'Court outcome recorded',
        message: `An external Court outcome has been recorded for your case ${caseRecord.caseNumber} (${caseRecord.title}).`,
      });

      return {
        case: {
          id: caseRecord.id,
          caseNumber: caseRecord.caseNumber,
          currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
          currentLevel: CaseStage.COURT,
        },
        courtReferral: toCourtReferralRecord(updatedReferral),
      };
    },
    { timeout: 15000 },
  );
}

/**
 * Retrieves the Court referral record and pending/recorded status for a case.
 */
export async function getCourtReferral(
  actor: AuthenticatedUser,
  caseId: string,
): Promise<CourtReferralRecord | null> {
  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      studentId: true,
      departmentId: true,
      currentStatus: true,
      currentLevel: true,
      courtReferral: { select: courtReferralSelect },
    },
  });

  if (!caseRecord) {
    throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
  }

  if (!(await canReadCase(actor, caseRecord))) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.');
  }

  return caseRecord.courtReferral ? toCourtReferralRecord(caseRecord.courtReferral) : null;
}

export const courtReferralService = {
  referCaseToCourt,
  recordCourtOutcome,
  getCourtReferral,
};
