import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  groupBy: vi.fn(),
  count: vi.fn(),
  findMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: {
      groupBy: mocks.groupBy,
      count: mocks.count,
      findMany: mocks.findMany,
    },
    $transaction: mocks.transaction,
  },
}));

import { buildCaseScopeWhere } from '../../src/services/case.service';
import { caseReportService } from '../../src/services/case-report.service';
import type { AuthenticatedUser } from '../../src/types/express';
import type { CaseReportQuery } from '../../src/validators/case-report.validator';

function actor(role: RoleName, overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return { id: `user-${role}`, role, departmentId: null, ...overrides };
}

function reportQuery(overrides: Partial<CaseReportQuery> = {}): CaseReportQuery {
  return { page: 1, limit: 10, ...overrides };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.groupBy.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.findMany.mockResolvedValue([]);
  mocks.transaction.mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries));
});

describe('caseReportService.getSummary', () => {
  it('counts disjoint status groups and keeps the total distinct', async () => {
    const user = actor(RoleName.COLLEGE);
    mocks.groupBy.mockResolvedValue([
      { currentStatus: CaseStatus.SUBMITTED, _count: { _all: 2 } },
      { currentStatus: CaseStatus.UNDER_INVESTIGATION, _count: { _all: 3 } },
      { currentStatus: CaseStatus.ESCALATED_TO_COLLEGE, _count: { _all: 4 } },
      { currentStatus: CaseStatus.RESOLVED_CLOSED, _count: { _all: 1 } },
      { currentStatus: CaseStatus.COURT_OUTCOME_RECORDED, _count: { _all: 2 } },
    ]);

    const result = await caseReportService.getSummary(user);

    expect(mocks.groupBy).toHaveBeenCalledWith({
      by: ['currentStatus'],
      where: buildCaseScopeWhere(user),
      _count: { _all: true },
    });
    expect(result).toEqual({
      submittedCases: 2,
      pendingCases: 5,
      resolvedCases: 1,
      escalatedCases: 4,
      totalCases: 12,
    });
    expect(
      result.submittedCases + result.pendingCases + result.resolvedCases + result.escalatedCases,
    ).toBe(result.totalCases);
  });

  it.each([
    [RoleName.DEPARTMENT, { departmentId: 'dept-1' }],
    [RoleName.COLLEGE, {}],
    [RoleName.ACADEMIC_VICE_PRESIDENT, {}],
    [RoleName.PRESIDENT, {}],
  ] as const)('applies the existing %s scope to summary counts', async (role, overrides) => {
    const user = actor(role, overrides);

    await caseReportService.getSummary(user);

    expect(mocks.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: buildCaseScopeWhere(user) }),
    );
  });

  it('allows SYSTEM_ADMIN aggregate summary only, using no case-row selection', async () => {
    const user = actor(RoleName.SYSTEM_ADMIN);
    mocks.groupBy.mockResolvedValue([
      { currentStatus: CaseStatus.SUBMITTED, _count: { _all: 4 } },
      { currentStatus: CaseStatus.RESOLVED_CLOSED, _count: { _all: 2 } },
    ]);

    const summary = await caseReportService.getSummary(user);

    expect(summary).toEqual({
      submittedCases: 4,
      pendingCases: 0,
      resolvedCases: 2,
      escalatedCases: 0,
      totalCases: 6,
    });
    expect(mocks.groupBy).toHaveBeenCalledWith({
      by: ['currentStatus'],
      where: {},
      _count: { _all: true },
    });
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it.each([
    actor(RoleName.STUDENT),
    actor(RoleName.INITIAL_APPEAL_COMMITTEE),
  ])('denies roles without authorized report case scope: %s', async (user) => {
    await expect(caseReportService.getSummary(user)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(mocks.groupBy).not.toHaveBeenCalled();
  });

  it('denies department users without a department assignment before querying', async () => {
    await expect(caseReportService.getSummary(actor(RoleName.DEPARTMENT))).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(mocks.groupBy).not.toHaveBeenCalled();
  });
});

describe('caseReportService.listCases', () => {
  it('combines all filters with the role scope and selects only safe report fields', async () => {
    const user = actor(RoleName.DEPARTMENT, { departmentId: 'dept-1' });
    const query = reportQuery({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      status: CaseStatus.DEPARTMENT_REVIEW,
      departmentId: 'dept-1',
      categoryId: 'cat-1',
      page: 3,
      limit: 5,
    });
    mocks.count.mockResolvedValue(11);
    mocks.findMany.mockResolvedValue([
      {
        id: 'case-1',
        caseNumber: 'SAGMS-2026-0001',
        currentStatus: CaseStatus.DEPARTMENT_REVIEW,
        currentLevel: CaseStage.DEPARTMENT,
        submissionDate: new Date('2026-03-15T12:00:00.000Z'),
        closedAt: null,
        department: { name: 'Software Engineering' },
        category: { name: 'Academic-related' },
      },
    ]);

    const result = await caseReportService.listCases(user, query);
    const expectedWhere = {
      AND: [
        buildCaseScopeWhere(user),
        {
          submissionDate: {
            gte: new Date('2026-03-01T00:00:00.000Z'),
            lt: new Date('2026-04-01T00:00:00.000Z'),
          },
        },
        { currentStatus: CaseStatus.DEPARTMENT_REVIEW },
        { departmentId: 'dept-1' },
        { categoryId: 'cat-1' },
      ],
    };

    expect(mocks.count).toHaveBeenCalledWith({ where: expectedWhere });
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: expectedWhere,
      orderBy: [{ submissionDate: 'desc' }, { id: 'asc' }],
      skip: 10,
      take: 5,
      select: {
        id: true,
        caseNumber: true,
        currentStatus: true,
        currentLevel: true,
        submissionDate: true,
        closedAt: true,
        department: { select: { name: true } },
        category: { select: { name: true } },
      },
    });
    expect(result.meta).toEqual({ page: 3, limit: 5, totalItems: 11, totalPages: 3 });
    expect(result.items[0]).not.toHaveProperty('description');
    expect(result.items[0]).not.toHaveProperty('investigationReports');
    expect(result.items[0]).not.toHaveProperty('decisions');
  });

  it('does not let department filters override the assigned department scope', async () => {
    const user = actor(RoleName.DEPARTMENT, { departmentId: 'dept-1' });

    await expect(
      caseReportService.listCases(user, reportQuery({ departmentId: 'dept-2' })),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it('denies SYSTEM_ADMIN case-level reports without querying confidential case rows', async () => {
    await expect(
      caseReportService.listCases(actor(RoleName.SYSTEM_ADMIN), reportQuery()),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it('keeps filters inside the existing college authorization scope', async () => {
    const user = actor(RoleName.COLLEGE);

    await caseReportService.listCases(
      user,
      reportQuery({ departmentId: 'dept-1', categoryId: 'cat-1' }),
    );

    const [{ where }] = mocks.count.mock.calls[0] as [{ where: { AND: unknown[] } }];
    expect(where.AND[0]).toEqual(buildCaseScopeWhere(user));
    expect(where.AND.slice(1)).toEqual([
      { departmentId: 'dept-1' },
      { categoryId: 'cat-1' },
    ]);
  });
});
