import { CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { canAccessCase } from './authorization.service';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import type { ListCasesQuery } from '../validators/case.validator';

const caseDetailSelect: Prisma.CaseSelect = {
  id: true,
  caseNumber: true,
  title: true,
  description: true,
  currentStatus: true,
  currentLevel: true,
  submissionDate: true,
  closedAt: true,
  updatedAt: true,
  studentId: true,
  departmentId: true,
  student: {
    select: { id: true, fullName: true, email: true, studentIdNumber: true },
  },
  department: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  documents: {
    orderBy: { uploadDate: 'desc' },
    select: {
      id: true,
      caseId: true,
      documentType: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      uploadDate: true,
    },
  },
  investigationReports: {
    orderBy: { reportDate: 'asc' },
    select: {
      id: true,
      caseId: true,
      preparedById: true,
      summary: true,
      findings: true,
      reportDate: true,
    },
  },
  decisions: {
    orderBy: { decisionDate: 'asc' },
    select: {
      id: true,
      caseId: true,
      authorityLevel: true,
      outcome: true,
      description: true,
      recommendation: true,
      decisionDate: true,
    },
  },
  histories: {
    orderBy: { activityDate: 'asc' },
    select: {
      id: true,
      activityDescription: true,
      previousStatus: true,
      newStatus: true,
      activityDate: true,
    },
  },
};

const PRE_DEPARTMENT_STATUSES: readonly CaseStatus[] = [
  CaseStatus.SUBMITTED,
  CaseStatus.UNDER_INVESTIGATION,
];

export function buildCaseScopeWhere(user: AuthenticatedUser): Prisma.CaseWhereInput {
  switch (user.role) {
    case RoleName.STUDENT:
      return { studentId: user.id };

    case RoleName.INITIAL_APPEAL_COMMITTEE:
      return {
        OR: [
          { currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE },
          { currentStatus: { in: [...PRE_DEPARTMENT_STATUSES] } },
        ],
      };

    case RoleName.DEPARTMENT:
      if (!user.departmentId) {
        throw new ApiError(403, 'FORBIDDEN', 'Your account is not linked to a department.');
      }
      return {
        departmentId: user.departmentId,
        currentStatus: { notIn: [...PRE_DEPARTMENT_STATUSES] },
      };

    case RoleName.COLLEGE:
      return { currentLevel: CaseStage.COLLEGE };

    case RoleName.ACADEMIC_VICE_PRESIDENT:
      return { currentLevel: CaseStage.ACADEMIC_VICE_PRESIDENT };

    case RoleName.PRESIDENT:
      return {
        currentLevel: { in: [CaseStage.PRESIDENT, CaseStage.COURT] },
      };

    case RoleName.SYSTEM_ADMIN:
    default:
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to list cases.');
  }
}

export async function listCases(user: AuthenticatedUser, query: ListCasesQuery) {
  const scopeWhere = buildCaseScopeWhere(user);
  const where: Prisma.CaseWhereInput = query.status
    ? { AND: [scopeWhere, { currentStatus: query.status }] }
    : scopeWhere;

  const skip = (query.page - 1) * query.limit;

  const [totalItems, cases] = await Promise.all([
    prisma.case.count({ where }),
    prisma.case.findMany({
      where,
      orderBy: [{ submissionDate: 'desc' }, { id: 'asc' }],
      skip,
      take: query.limit,
      select: {
        id: true,
        caseNumber: true,
        title: true,
        currentStatus: true,
        currentLevel: true,
        submissionDate: true,
        closedAt: true,
        department: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        student: { select: { id: true, fullName: true } },
      },
    }),
  ]);

  return {
    items: cases,
    meta: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages: Math.ceil(totalItems / query.limit),
    },
  };
}

export async function getCaseDetail(user: AuthenticatedUser, caseId: string) {
  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    select: caseDetailSelect,
  });

  if (!caseRecord) {
    throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
  }

  if (!canAccessCase(user, caseRecord)) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.');
  }

  if (user.role !== RoleName.STUDENT) {
    return caseRecord;
  }

  return {
    ...caseRecord,
    documents: caseRecord.documents.filter(
      (document) => document.documentType !== DocumentType.INVESTIGATION_REPORT,
    ),
    investigationReports: [],
    decisions: caseRecord.decisions.map((decision) => ({
      ...decision,
      recommendation: null,
    })),
  };
}
