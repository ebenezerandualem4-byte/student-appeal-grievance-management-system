import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';
import { canReadCase } from './authorization.service';
import { ApiError } from '../utils/apiError';
import type { CreateInvestigationReportInput } from '../validators/iac-investigation.validator';
import { CaseHistoryEventType, recordCaseHistory } from './case-history.service';
import {
  notificationService,
  NotificationEventType,
} from './notification.service';

export interface AuthActor {
  id: string;
  role: RoleName;
  departmentId: string | null;
}

export interface ForwardToDepartmentResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: CaseStatus;
    currentLevel: CaseStage;
  };
  departmentName: string;
  reportCount: number;
}

function assertInitialAppealCommittee(actor: AuthActor): void {
  if (actor.role !== RoleName.INITIAL_APPEAL_COMMITTEE) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Only the Initial Appeal Committee can perform this action.',
    );
  }
}

function assertAssignedToInitialAppealCommittee(currentLevel: CaseStage): void {
  if (currentLevel !== CaseStage.INITIAL_APPEAL_COMMITTEE) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      'This case is no longer assigned to the Initial Appeal Committee.',
    );
  }
}

export async function createReport(
  actor: AuthActor,
  caseId: string,
  input: CreateInvestigationReportInput,
) {
  assertInitialAppealCommittee(actor);

  return prisma.$transaction(async (tx) => {
    const investigationCase = await tx.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        caseNumber: true,
        title: true,
        studentId: true,
        currentStatus: true,
        currentLevel: true,
      },
    });

    if (!investigationCase) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
    }

    assertAssignedToInitialAppealCommittee(investigationCase.currentLevel);

    if (
      investigationCase.currentStatus !== CaseStatus.SUBMITTED &&
      investigationCase.currentStatus !== CaseStatus.UNDER_INVESTIGATION
    ) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        `Cannot create an investigation report while the case is in status ${investigationCase.currentStatus}.`,
      );
    }

    const report = await tx.investigationReport.create({
      data: {
        caseId,
        preparedById: actor.id,
        summary: input.summary,
        findings: input.findings,
      },
    });

    const nextStatus = CaseStatus.UNDER_INVESTIGATION;

    if (investigationCase.currentStatus !== nextStatus) {
      await tx.case.update({
        where: { id: caseId },
        data: { currentStatus: nextStatus },
      });
    }

    if (investigationCase.currentStatus === CaseStatus.SUBMITTED) {
      await notificationService.createCaseEventNotification({
        studentId: investigationCase.studentId,
        caseId,
        caseNumber: investigationCase.caseNumber,
        eventType: NotificationEventType.CASE_UNDER_INVESTIGATION,
        tx,
      });
    }

    if (investigationCase.currentStatus === CaseStatus.SUBMITTED) {
      await recordCaseHistory({
        tx,
        caseId,
        actorId: actor.id,
        eventType: CaseHistoryEventType.INVESTIGATION_CREATED,
        description: 'Investigation started.',
        previousStatus: investigationCase.currentStatus,
        newStatus: nextStatus,
      });
    }

    await recordCaseHistory({
      tx,
      caseId,
      actorId: actor.id,
      eventType: CaseHistoryEventType.INVESTIGATION_REPORT_CREATED,
      description: 'Investigation report created.',
      previousStatus: nextStatus,
      newStatus: nextStatus,
    });

    return report;
  });
}

export async function forwardToDepartment(
  actor: AuthActor,
  caseId: string,
): Promise<ForwardToDepartmentResult> {
  assertInitialAppealCommittee(actor);

  return prisma.$transaction(async (tx) => {
    const investigationCase = await tx.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        caseNumber: true,
        title: true,
        studentId: true,
        currentStatus: true,
        currentLevel: true,
        department: { select: { name: true } },
        _count: { select: { investigationReports: true } },
      },
    });

    if (!investigationCase) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
    }

    assertAssignedToInitialAppealCommittee(investigationCase.currentLevel);

    if (investigationCase.currentStatus !== CaseStatus.UNDER_INVESTIGATION) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        `Cannot forward the case while it is in status ${investigationCase.currentStatus}.`,
      );
    }

    const reportCount = investigationCase._count.investigationReports;
    if (reportCount < 1) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        'At least one investigation report is required before forwarding the case.',
      );
    }

    const departmentName = investigationCase.department.name;

    const transition = await tx.case.updateMany({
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

    if (transition.count !== 1) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        'The case has already been forwarded or is no longer under investigation.',
      );
    }

    await recordCaseHistory({
      tx,
      caseId,
      actorId: actor.id,
      eventType: CaseHistoryEventType.INVESTIGATION_FORWARDED,
      description: `Case forwarded to the ${departmentName} for review.`,
      previousStatus: CaseStatus.UNDER_INVESTIGATION,
      newStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
    });

    await notificationService.createCaseEventNotification({
      studentId: investigationCase.studentId,
      caseId,
      caseNumber: investigationCase.caseNumber,
      eventType: NotificationEventType.CASE_FORWARDED,
      departmentName,
      tx,
    });

    return {
      case: {
        id: investigationCase.id,
        caseNumber: investigationCase.caseNumber,
        currentStatus: CaseStatus.FORWARDED_TO_DEPARTMENT,
        currentLevel: CaseStage.DEPARTMENT,
      },
      departmentName,
      reportCount,
    };
  });
}

export async function listInvestigationReports(actor: AuthActor, caseId: string) {
  if (actor.role === RoleName.STUDENT) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'You do not have permission to view investigation reports.',
    );
  }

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

  if (!(await canReadCase(actor, caseRecord))) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.');
  }

  return prisma.investigationReport.findMany({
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
}
