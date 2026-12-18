import { CaseStatus, RoleName } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { Permissions, hasPermission } from '../config/permissions';
import { prisma } from '../config/prisma';
import { buildCaseScopeWhere } from './case.service';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import type { CaseReportQuery } from '../validators/case-report.validator';

const ESCALATED_STATUSES: readonly CaseStatus[] = [
  CaseStatus.ESCALATED_TO_COLLEGE,
  CaseStatus.ESCALATED_TO_AVP,
  CaseStatus.ESCALATED_TO_PRESIDENT,
];

// Escalated cases are a separate bucket so summary categories never overlap.
const PENDING_STATUSES: readonly CaseStatus[] = [
  CaseStatus.UNDER_INVESTIGATION,
  CaseStatus.FORWARDED_TO_DEPARTMENT,
  CaseStatus.DEPARTMENT_REVIEW,
  CaseStatus.COLLEGE_REVIEW,
  CaseStatus.AVP_REVIEW,
  CaseStatus.PRESIDENT_REVIEW,
  CaseStatus.REFERRED_TO_COURT,
  CaseStatus.COURT_OUTCOME_RECORDED,
];

const caseReportSelect = {
  id: true,
  caseNumber: true,
  currentStatus: true,
  currentLevel: true,
  submissionDate: true,
  closedAt: true,
  department: { select: { name: true } },
  category: { select: { name: true } },
} satisfies Prisma.CaseSelect;

function assertCanViewReports(user: AuthenticatedUser): void {
  if (!hasPermission(user.role, Permissions.REPORT_VIEW)) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view reports.');
  }
}

function countStatuses(
  counts: Map<CaseStatus, number>,
  statuses: readonly CaseStatus[],
): number {
  return statuses.reduce((total, status) => total + (counts.get(status) ?? 0), 0);
}

function getEndDateExclusive(endDate: string): Date {
  const date = new Date(`${endDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function buildReportWhere(
  user: AuthenticatedUser,
  query: CaseReportQuery,
): Prisma.CaseWhereInput {
  assertCanViewReports(user);
  const scopeWhere = buildCaseScopeWhere(user);

  if (
    user.role === RoleName.DEPARTMENT &&
    query.departmentId !== undefined &&
    query.departmentId !== user.departmentId
  ) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'You can only view reports for your assigned department.',
    );
  }

  const conditions: Prisma.CaseWhereInput[] = [scopeWhere];

  if (query.startDate || query.endDate) {
    const submissionDate: Prisma.DateTimeFilter = {};
    if (query.startDate) {
      submissionDate.gte = new Date(`${query.startDate}T00:00:00.000Z`);
    }
    if (query.endDate) {
      submissionDate.lt = getEndDateExclusive(query.endDate);
    }
    conditions.push({ submissionDate });
  }

  if (query.status) {
    conditions.push({ currentStatus: query.status });
  }

  if (query.departmentId) {
    conditions.push({ departmentId: query.departmentId });
  }

  if (query.categoryId) {
    conditions.push({ categoryId: query.categoryId });
  }

  return { AND: conditions };
}

export const caseReportService = {
  async getSummary(user: AuthenticatedUser) {
    assertCanViewReports(user);
    // The SRS and role matrix grant SYSTEM_ADMIN aggregate reports, not case-row access.
    const scopeWhere =
      user.role === RoleName.SYSTEM_ADMIN ? {} : buildCaseScopeWhere(user);
    const groupedCounts = await prisma.case.groupBy({
      by: ['currentStatus'],
      where: scopeWhere,
      _count: { _all: true },
    });

    const counts = new Map(
      groupedCounts.map(({ currentStatus, _count }) => [currentStatus, _count._all]),
    );

    return {
      submittedCases: counts.get(CaseStatus.SUBMITTED) ?? 0,
      pendingCases: countStatuses(counts, PENDING_STATUSES),
      resolvedCases: counts.get(CaseStatus.RESOLVED_CLOSED) ?? 0,
      escalatedCases: countStatuses(counts, ESCALATED_STATUSES),
      totalCases: groupedCounts.reduce((total, row) => total + row._count._all, 0),
    };
  },

  async listCases(user: AuthenticatedUser, query: CaseReportQuery) {
    const where = buildReportWhere(user, query);
    const [totalItems, items] = await prisma.$transaction([
      prisma.case.count({ where }),
      prisma.case.findMany({
        where,
        orderBy: [{ submissionDate: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        select: caseReportSelect,
      }),
    ]);

    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  },
};
