import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseStage, CaseStatus, RoleName } from '@prisma/client';

const { prismaMock, txMock } = vi.hoisted(() => {
  const txMock = {
    case: {
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    investigationReport: { create: vi.fn() },
    caseHistory: { create: vi.fn() },
    notification: { create: vi.fn() },
  };

  return {
    txMock,
    prismaMock: {
      $transaction: vi.fn(),
      case: { findUnique: vi.fn() },
      investigationReport: { findMany: vi.fn() },
    },
  };
});

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));

import {
  createReport,
  forwardToDepartment,
  listInvestigationReports,
} from '../../src/services/iac-investigation.service';

const iacActor = {
  id: 'iac-user-1',
  role: RoleName.INITIAL_APPEAL_COMMITTEE,
  departmentId: null,
};

const studentActor = {
  id: 'student-user-1',
  role: RoleName.STUDENT,
  departmentId: null,
};

const departmentId = 'dept-1';

const departmentActor = {
  id: 'department-user-1',
  role: RoleName.DEPARTMENT,
  departmentId,
};

const collegeActor = {
  id: 'college-user-1',
  role: RoleName.COLLEGE,
  departmentId: null,
};

const caseId = 'clx1234567890abcdefghij';
const departmentName = 'Computer Science';
const caseNumber = 'SAGMS-2026-0001';
const caseTitle = 'Grade appeal';
const studentId = 'student-user-1';

const baseCase = {
  id: caseId,
  caseNumber,
  title: caseTitle,
  studentId,
  currentStatus: CaseStatus.SUBMITTED,
  currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) =>
    callback(txMock),
  );
});

describe('createReport', () => {
  it('rejects a non-IAC actor with 403', async () => {
    await expect(
      createReport(studentActor, caseId, { summary: 'summary', findings: 'findings' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('returns 404 when the case does not exist', async () => {
    txMock.case.findUnique.mockResolvedValue(null);

    await expect(
      createReport(iacActor, caseId, { summary: 'summary', findings: 'findings' }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CASE_NOT_FOUND' });
  });

  it('returns 409 when the case is not assigned to the IAC', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...baseCase,
      currentLevel: CaseStage.DEPARTMENT,
    });

    await expect(
      createReport(iacActor, caseId, { summary: 'summary', findings: 'findings' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
  });

  it('returns 409 when the case status does not allow investigation', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...baseCase,
      currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    });

    await expect(
      createReport(iacActor, caseId, { summary: 'summary', findings: 'findings' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
  });

  it('does not create history when investigation report creation fails', async () => {
    const reportError = new Error('Report insert failed');
    txMock.case.findUnique.mockResolvedValue(baseCase);
    txMock.investigationReport.create.mockRejectedValue(reportError);

    await expect(
      createReport(iacActor, caseId, { summary: 'summary', findings: 'findings' }),
    ).rejects.toBe(reportError);

    expect(txMock.case.update).not.toHaveBeenCalled();
    expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    expect(txMock.notification.create).not.toHaveBeenCalled();
  });

  it('creates the report, moves SUBMITTED to UNDER_INVESTIGATION, logs history and notifies the student', async () => {
    const report = { id: 'report-1' };
    txMock.case.findUnique.mockResolvedValue(baseCase);
    txMock.investigationReport.create.mockResolvedValue(report);
    txMock.case.update.mockResolvedValue({});
    txMock.caseHistory.create.mockResolvedValue({});
    txMock.notification.create.mockResolvedValue({});

    const result = await createReport(iacActor, caseId, {
      summary: 'Findings summary',
      findings: 'Detailed findings',
    });

    expect(result).toBe(report);
    expect(txMock.investigationReport.create).toHaveBeenCalledWith({
      data: {
        caseId,
        preparedById: iacActor.id,
        summary: 'Findings summary',
        findings: 'Detailed findings',
      },
    });
    expect(txMock.case.update).toHaveBeenCalledWith({
      where: { id: caseId },
      data: { currentStatus: CaseStatus.UNDER_INVESTIGATION },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: iacActor.id,
        activityDescription: 'INVESTIGATION_CREATED: Investigation started.',
        previousStatus: CaseStatus.SUBMITTED,
        newStatus: CaseStatus.UNDER_INVESTIGATION,
      },
    });
    expect(txMock.caseHistory.create).toHaveBeenNthCalledWith(2, {
      data: {
        caseId,
        userId: iacActor.id,
        activityDescription: 'INVESTIGATION_REPORT_CREATED: Investigation report created.',
        previousStatus: CaseStatus.UNDER_INVESTIGATION,
        newStatus: CaseStatus.UNDER_INVESTIGATION,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledTimes(1);
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case under investigation',
        message: `Your case ${caseNumber} (${caseTitle}) is now under investigation by the Initial Appeal Committee.`,
      },
    });
  });

  it('does not re-notify or re-update status when already UNDER_INVESTIGATION', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...baseCase,
      currentStatus: CaseStatus.UNDER_INVESTIGATION,
    });
    txMock.investigationReport.create.mockResolvedValue({ id: 'report-2' });
    txMock.caseHistory.create.mockResolvedValue({});

    const result = await createReport(iacActor, caseId, {
      summary: 'Second report',
      findings: 'More findings',
    });

    expect(result).toEqual({ id: 'report-2' });
    expect(txMock.case.update).not.toHaveBeenCalled();
    expect(txMock.notification.create).not.toHaveBeenCalled();
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: iacActor.id,
        activityDescription: 'INVESTIGATION_REPORT_CREATED: Investigation report created.',
        previousStatus: CaseStatus.UNDER_INVESTIGATION,
        newStatus: CaseStatus.UNDER_INVESTIGATION,
      },
    });
  });
});

describe('forwardToDepartment', () => {
  const readyCase = {
    ...baseCase,
    currentStatus: CaseStatus.UNDER_INVESTIGATION,
    department: { name: departmentName },
    _count: { investigationReports: 1 },
  };

  it('rejects a non-IAC actor with 403', async () => {
    await expect(forwardToDepartment(studentActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('returns 404 when the case does not exist', async () => {
    txMock.case.findUnique.mockResolvedValue(null);

    await expect(forwardToDepartment(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'CASE_NOT_FOUND',
    });
  });

  it('returns 409 when the case is not assigned to the IAC', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...readyCase,
      currentLevel: CaseStage.DEPARTMENT,
    });

    await expect(forwardToDepartment(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
  });

  it('returns 409 when the case is not UNDER_INVESTIGATION', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...readyCase,
      currentStatus: CaseStatus.SUBMITTED,
    });

    await expect(forwardToDepartment(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
  });

  it('returns 409 when no investigation report exists', async () => {
    txMock.case.findUnique.mockResolvedValue({
      ...readyCase,
      _count: { investigationReports: 0 },
    });

    await expect(forwardToDepartment(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
      message: 'At least one investigation report is required before forwarding the case.',
    });
    expect(txMock.case.updateMany).not.toHaveBeenCalled();
  });

  it('returns 409 when the guarded update does not transition (race)', async () => {
    txMock.case.findUnique.mockResolvedValue(readyCase);
    txMock.case.updateMany.mockResolvedValue({ count: 0 });

    await expect(forwardToDepartment(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE_TRANSITION',
    });
    expect(txMock.caseHistory.create).not.toHaveBeenCalled();
    expect(txMock.notification.create).not.toHaveBeenCalled();
  });

  it('forwards the case, logs history and notifies the student', async () => {
    txMock.case.findUnique.mockResolvedValue(readyCase);
    txMock.case.updateMany.mockResolvedValue({ count: 1 });
    txMock.caseHistory.create.mockResolvedValue({});
    txMock.notification.create.mockResolvedValue({});

    const result = await forwardToDepartment(iacActor, caseId);

    expect(result).toEqual({
      case: {
        id: caseId,
        caseNumber,
        currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
        currentLevel: CaseStage.DEPARTMENT,
      },
      departmentName,
      reportCount: 1,
    });
    expect(txMock.case.updateMany).toHaveBeenCalledWith({
      where: {
        id: caseId,
        currentStatus: CaseStatus.UNDER_INVESTIGATION,
        currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      },
      data: {
        currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
        currentLevel: CaseStage.DEPARTMENT,
      },
    });
    expect(txMock.caseHistory.create).toHaveBeenCalledWith({
      data: {
        caseId,
        userId: iacActor.id,
        activityDescription: `INVESTIGATION_FORWARDED: Case forwarded to the ${departmentName} for review.`,
        previousStatus: CaseStatus.UNDER_INVESTIGATION,
        newStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
      },
    });
    expect(txMock.notification.create).toHaveBeenCalledWith({
      data: {
        userId: studentId,
        caseId,
        title: 'Case forwarded to department',
        message: `Your case ${caseNumber} (${caseTitle}) has been forwarded to the ${departmentName} for review.`,
      },
    });
  });
});

describe('listInvestigationReports', () => {
  const forwardedCase = {
    id: caseId,
    studentId,
    departmentId,
    currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    currentLevel: CaseStage.DEPARTMENT,
  };

  it('rejects a student with 403 without touching the database', async () => {
    await expect(listInvestigationReports(studentActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(prismaMock.case.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.investigationReport.findMany).not.toHaveBeenCalled();
  });

  it('returns 404 when the case does not exist', async () => {
    prismaMock.case.findUnique.mockResolvedValue(null);

    await expect(listInvestigationReports(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'CASE_NOT_FOUND',
    });

    expect(prismaMock.investigationReport.findMany).not.toHaveBeenCalled();
  });

  it('lets the IAC read reports while the case is still at the committee', async () => {
    const reports = [{ id: 'report-1' }];
    prismaMock.case.findUnique.mockResolvedValue(baseCase);
    prismaMock.investigationReport.findMany.mockResolvedValue(reports);

    const result = await listInvestigationReports(iacActor, caseId);

    expect(result).toBe(reports);
    expect(prismaMock.investigationReport.findMany).toHaveBeenCalledWith({
      where: { caseId },
      orderBy: { reportDate: 'asc' },
      select: {
        id: true,
        caseId: true,
        preparedById: true,
        summary: true,
        findings: true,
        reportDate: true,
      },
    });
  });

  it('rejects a department user before the case is forwarded', async () => {
    prismaMock.case.findUnique.mockResolvedValue(baseCase);

    await expect(listInvestigationReports(departmentActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(prismaMock.investigationReport.findMany).not.toHaveBeenCalled();
  });

  it('lets the owning department read reports after forwarding', async () => {
    prismaMock.case.findUnique.mockResolvedValue(forwardedCase);
    prismaMock.investigationReport.findMany.mockResolvedValue([]);

    await expect(listInvestigationReports(departmentActor, caseId)).resolves.toEqual([]);
  });

  it('rejects a department outside the case department', async () => {
    prismaMock.case.findUnique.mockResolvedValue(forwardedCase);

    await expect(
      listInvestigationReports({ ...departmentActor, departmentId: 'dept-2' }, caseId),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('lets College read reports only once the case reaches College', async () => {
    prismaMock.case.findUnique.mockResolvedValue(forwardedCase);

    await expect(listInvestigationReports(collegeActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    prismaMock.case.findUnique.mockResolvedValue({
      ...forwardedCase,
      currentLevel: CaseStage.COLLEGE,
      currentStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    });
    prismaMock.investigationReport.findMany.mockResolvedValue([]);

    await expect(listInvestigationReports(collegeActor, caseId)).resolves.toEqual([]);
  });

  it('lets a previous Department authority read reports after escalation, while blocking IAC', async () => {
    const escalatedToCollege = {
      ...forwardedCase,
      currentLevel: CaseStage.COLLEGE,
      currentStatus: CaseStatus.ESCALATED_TO_COLLEGE,
    };

    prismaMock.case.findUnique.mockResolvedValue(escalatedToCollege);
    prismaMock.investigationReport.findMany.mockResolvedValue([{ id: 'report-1' }]);

    await expect(listInvestigationReports(departmentActor, caseId)).resolves.toEqual([
      { id: 'report-1' },
    ]);

    await expect(listInvestigationReports(iacActor, caseId)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });
});
