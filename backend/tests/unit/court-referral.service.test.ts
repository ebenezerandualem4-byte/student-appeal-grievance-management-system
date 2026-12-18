import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseStage, CaseStatus, RoleName } from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    courtReferral: {
      create: vi.fn(),
      update: vi.fn(),
    },
    caseHistory: { create: vi.fn() },
    notification: { create: vi.fn() },
  };

  return {
    txMock,
    prismaMock: {
      $transaction: vi.fn(),
      case: { findUnique: vi.fn() },
    },
  };
});

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));

import {
  getCourtReferral,
  recordCourtOutcome,
  referCaseToCourt,
} from '../../src/services/court-referral.service';
import {
  adminActor,
  avpActor,
  caseId,
  caseNumber,
  caseTitle,
  collegeActor,
  departmentActor,
  iacActor,
  presidentActor,
  studentActor,
  studentId,
} from '../helpers/decision-fixtures';

const baseReferral = {
  id: 'referral-1',
  caseId,
  referredById: presidentActor.id,
  referralDate: new Date('2026-12-17T10:00:00.000Z'),
  referralDetails: 'Referred to Debre Berhan Zonal Court with certified case file.',
  courtOutcome: null,
  outcomeDate: null,
  referredBy: { id: presidentActor.id, fullName: 'President User' },
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('referCaseToCourt', () => {
  const presidentCase = {
    id: caseId,
    caseNumber,
    title: caseTitle,
    studentId,
    currentStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
    currentLevel: CaseStage.PRESIDENT,
    courtReferral: null,
  };

  it('rejects non-President actors with 403 without touching the database', async () => {
    for (const actor of [
      studentActor,
      iacActor,
      departmentActor,
      collegeActor,
      avpActor,
      adminActor,
    ]) {
      await expect(referCaseToCourt(actor, caseId, 'Court referral details')).rejects.toMatchObject(
        { statusCode: 403, code: 'FORBIDDEN' },
      );
    }

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('returns 404 when the case does not exist', async () => {
    txMock.case.findUnique.mockResolvedValue(null);

    await expect(
      referCaseToCourt(presidentActor, caseId, 'Court referral details'),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CASE_NOT_FOUND' });
  });

  it('rejects duplicate referrals with 409', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...presidentCase,
      courtReferral: { id: 'referral-1' },
    });

    await expect(
      referCaseToCourt(presidentActor, caseId, 'Duplicate referral'),
    ).rejects.toMatchObject({ statusCode: 409, code: 'COURT_REFERRAL_ALREADY_EXISTS' });

    expect(txMock.courtReferral.create).not.toHaveBeenCalled();
  });

  it('rejects referring cases outside the President stage or already closed', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...presidentCase,
      currentLevel: CaseStage.COLLEGE,
      currentStatus: CaseStatus.COLLEGE_REVIEW,
    });

    await expect(referCaseToCourt(presidentActor, caseId, 'Too early')).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });

    txMock.case.findUnique.mockResolvedValue({
      ...presidentCase,
      currentLevel: CaseStage.CLOSED,
      currentStatus: CaseStatus.RESOLVED_CLOSED,
    });

    await expect(referCaseToCourt(presidentActor, caseId, 'Already closed')).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
  });

  it('refers a President-stage case to Court atomically without writing a Decision', async () => {
    txMock.case.findUnique.mockResolvedValue(presidentCase);
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.courtReferral.create.mockResolvedValue(baseReferral);
    txMock.caseHistory.create.mockResolvedValue({});
    txMock.notification.create.mockResolvedValue({});

    const result = await referCaseToCourt(presidentActor, caseId, baseReferral.referralDetails);

    expect(result).toEqual({
      case: {
        id: caseId,
        caseNumber,
        currentStatus: CaseStatus.REFERRED_TO_COURT,
        currentLevel: CaseStage.COURT,
      },
      courtReferral: {
        ...baseReferral,
        status: 'PENDING',
      },
    });
    expect(txMock.courtReferral.create).toHaveBeenCalledWith({
      data: {
        caseId,
        referredById: presidentActor.id,
        referralDetails: baseReferral.referralDetails,
      },
      select: expect.any(Object),
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: presidentActor.id,
        activityDescription: 'Case referred to external Court.',
        previousStatus: CaseStatus.ESCALATED_TO_PRESIDENT,
        newStatus: CaseStatus.REFERRED_TO_COURT,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case referred to Court',
        message: expect.stringContaining(caseNumber),
      },
    });
  });

  it('does not log history if the guarded update loses a race', async () => {
    txMock.case.findUnique.mockResolvedValue(presidentCase);
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(referCaseToCourt(presidentActor, caseId, 'Race check')).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });

    expect(txMock.courtReferral.create).not.toHaveBeenCalled();
    expect(txMock.caseHistory.create).not.toHaveBeenCalled();
  });
});

describe('recordCourtOutcome', () => {
  const referredCase = {
    id: caseId,
    caseNumber,
    title: caseTitle,
    studentId,
    currentStatus: CaseStatus.REFERRED_TO_COURT,
    currentLevel: CaseStage.COURT,
    courtReferral: { id: 'referral-1', courtOutcome: null },
  };

  it('rejects unauthorized roles with 403', async () => {
    for (const actor of [studentActor, iacActor, departmentActor, collegeActor, avpActor]) {
      await expect(
        recordCourtOutcome(actor, caseId, 'Court ruled in favor of student'),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    }

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rejects recording an outcome before a referral exists or when already recorded', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...referredCase,
      currentLevel: CaseStage.PRESIDENT,
      currentStatus: CaseStatus.PRESIDENT_REVIEW,
      courtReferral: null,
    });

    await expect(recordCourtOutcome(presidentActor, caseId, 'Outcome')).rejects.toMatchObject({
      statusCode: 409,
      code: 'COURT_REFERRAL_REQUIRED',
    });

    txMock.case.findUnique.mockResolvedValue({
      ...referredCase,
      currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
      courtReferral: { id: 'referral-1', courtOutcome: 'Already decided' },
    });

    await expect(recordCourtOutcome(adminActor, caseId, 'Overwrite attempt')).rejects.toMatchObject(
      { statusCode: 409, code: 'COURT_OUTCOME_ALREADY_RECORDED' },
    );
  });

  it.each([
    { label: 'President', actor: presidentActor },
    { label: 'System Admin', actor: adminActor },
  ])('allows $label to record Court outcome and keeps case at COURT stage', async ({ actor }) => {
    const outcomeText = 'Court ordered grade re-evaluation within 14 days.';
    const outcomeDate = new Date('2026-12-20T09:00:00.000Z');

    txMock.case.findUnique.mockResolvedValue(referredCase);
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.courtReferral.update.mockResolvedValue({
      ...baseReferral,
      courtOutcome: outcomeText,
      outcomeDate,
    });
    txMock.caseHistory.create.mockResolvedValue({});
    txMock.notification.create.mockResolvedValue({});

    const result = await recordCourtOutcome(actor, caseId, outcomeText);

    expect(result).toEqual({
      case: {
        id: caseId,
        caseNumber,
        currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
        currentLevel: CaseStage.COURT,
      },
      courtReferral: {
        ...baseReferral,
        courtOutcome: outcomeText,
        outcomeDate,
        status: 'RECORDED',
      },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: actor.id,
        activityDescription: 'External Court outcome recorded.',
        previousStatus: CaseStatus.REFERRED_TO_COURT,
        newStatus: CaseStatus.COURT_OUTCOME_RECORDED,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Court outcome recorded',
        message: expect.stringContaining(caseNumber),
      },
    });
  });
});

describe('getCourtReferral', () => {
  it('returns PENDING or RECORDED referral for authorized viewers and blocks unauthorized roles', async () => {
    prismaMock.case.findUnique.mockResolvedValue({
      id: caseId,
      studentId,
      departmentId: 'dept-se',
      currentStatus: CaseStatus.REFERRED_TO_COURT,
      currentLevel: CaseStage.COURT,
      courtReferral: baseReferral,
    });

    await expect(getCourtReferral(studentActor, caseId)).resolves.toMatchObject({
      status: 'PENDING',
      referralDetails: baseReferral.referralDetails,
    });
    await expect(getCourtReferral(presidentActor, caseId)).resolves.toMatchObject({
      status: 'PENDING',
    });
    await expect(getCourtReferral(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    await expect(
      getCourtReferral({ id: 'other-student', role: RoleName.STUDENT, departmentId: null }, caseId),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});
