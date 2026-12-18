import {
  AuthorityLevel,
  CaseStage,
  CaseStatus,
  DecisionOutcome,
  DocumentType,
  RoleName,
} from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { countMock, findManyMock, findUniqueMock } = vi.hoisted(() => ({
  countMock: vi.fn(),
  findManyMock: vi.fn(),
  findUniqueMock: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: { count: countMock, findMany: findManyMock, findUnique: findUniqueMock },
  },
}));

import { buildCaseScopeWhere, getCaseDetail, listCases } from '../../src/services/case.service';
import type { AuthenticatedUser } from '../../src/types/express';

function actor(role: RoleName, overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return { id: `user-${role}`, role, departmentId: null, ...overrides };
}

function detailRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'case-1',
    caseNumber: 'SAGMS-2026-0001',
    title: 'Unfair final exam grading',
    description: 'The final exam was graded incorrectly.',
    currentStatus: CaseStatus.SUBMITTED,
    currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
    submissionDate: new Date('2026-12-01T00:00:00.000Z'),
    closedAt: null,
    updatedAt: new Date('2026-12-02T00:00:00.000Z'),
    studentId: 'user-STUDENT',
    departmentId: 'dept-1',
    student: {
      id: 'user-STUDENT',
      fullName: 'Student One',
      email: 'student@example.com',
      studentIdNumber: 'DBU-001',
    },
    department: { id: 'dept-1', name: 'Software Engineering' },
    category: { id: 'cat-1', name: 'Academic-related' },
    documents: [
      {
        id: 'doc-1',
        caseId: 'case-1',
        documentType: DocumentType.EVIDENCE,
        fileName: 'grade-sheet.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1200,
        uploadDate: new Date('2026-12-01T01:00:00.000Z'),
      },
      {
        id: 'doc-2',
        caseId: 'case-1',
        documentType: DocumentType.INVESTIGATION_REPORT,
        fileName: 'report.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 800,
        uploadDate: new Date('2026-12-01T02:00:00.000Z'),
      },
      {
        id: 'doc-3',
        caseId: 'case-1',
        documentType: DocumentType.AUTHORITY_REPORT,
        fileName: 'dept-findings.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 900,
        uploadDate: new Date('2026-12-01T02:30:00.000Z'),
      },
    ],
    investigationReports: [
      {
        id: 'report-1',
        caseId: 'case-1',
        preparedById: 'iac-1',
        summary: 'Internal summary',
        findings: 'Internal findings',
        reportDate: new Date('2026-12-01T03:00:00.000Z'),
      },
    ],
    decisions: [
      {
        id: 'decision-1',
        caseId: 'case-1',
        authorityId: 'department-user',
        authorityLevel: AuthorityLevel.DEPARTMENT,
        outcome: DecisionOutcome.RESOLVED,
        description: 'The case was resolved.',
        recommendation: 'Internal recommendation',
        decisionDate: new Date('2026-12-05T00:00:00.000Z'),
      },
    ],
    escalations: [
      {
        id: 'escalation-1',
        caseId: 'case-1',
        fromAuthorityId: 'department-user',
        toAuthorityId: null,
        fromLevel: AuthorityLevel.DEPARTMENT,
        toLevel: AuthorityLevel.COLLEGE,
        reason: 'Unresolved at the Department level.',
        escalationDate: new Date('2026-12-04T00:00:00.000Z'),
        fromAuthority: { id: 'department-user', fullName: 'Department Head' },
      },
    ],
    histories: [
      {
        id: 'history-1',
        activityDescription: 'CASE_SUBMITTED: Case submitted by student.',
        previousStatus: null,
        newStatus: CaseStatus.SUBMITTED,
        activityDate: new Date('2026-12-01T00:00:00.000Z'),
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  countMock.mockResolvedValue(0);
  findManyMock.mockResolvedValue([]);
  findUniqueMock.mockResolvedValue(null);
});

describe('buildCaseScopeWhere', () => {
  it('limits students to their own cases', () => {
    expect(buildCaseScopeWhere(actor(RoleName.STUDENT))).toEqual({
      studentId: 'user-STUDENT',
    });
  });

  it('limits the IAC to its stage or pre-department statuses', () => {
    expect(buildCaseScopeWhere(actor(RoleName.INITIAL_APPEAL_COMMITTEE))).toEqual({
      OR: [
        { currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE },
        {
          currentStatus: {
            in: [CaseStatus.SUBMITTED, CaseStatus.UNDER_INVESTIGATION],
          },
        },
      ],
    });
  });

  it('limits department users to their own department cases (active and previously handled)', () => {
    expect(buildCaseScopeWhere(actor(RoleName.DEPARTMENT, { departmentId: 'dept-1' }))).toEqual({
      AND: [
        { departmentId: 'dept-1' },
        { NOT: { currentStatus: { in: [CaseStatus.SUBMITTED, CaseStatus.UNDER_INVESTIGATION] } } },
        {
          OR: [
            { currentLevel: { in: [CaseStage.DEPARTMENT] } },
            { decisions: { some: { authorityLevel: AuthorityLevel.DEPARTMENT } } },
            { escalations: { some: { fromLevel: AuthorityLevel.DEPARTMENT } } },
            { escalations: { some: { toLevel: AuthorityLevel.DEPARTMENT } } },
          ],
        },
      ],
    });
  });

  it('rejects a department user with no department', () => {
    expect(() => buildCaseScopeWhere(actor(RoleName.DEPARTMENT))).toThrowError(
      /not linked to a department/i,
    );
  });

  it('limits College users to College-stage or College-participated cases', () => {
    expect(buildCaseScopeWhere(actor(RoleName.COLLEGE))).toEqual({
      OR: [
        { currentLevel: { in: [CaseStage.COLLEGE] } },
        { decisions: { some: { authorityLevel: AuthorityLevel.COLLEGE } } },
        { escalations: { some: { fromLevel: AuthorityLevel.COLLEGE } } },
        { escalations: { some: { toLevel: AuthorityLevel.COLLEGE } } },
      ],
    });
  });

  it('limits the Academic Vice President to AVP-stage or AVP-participated cases', () => {
    expect(buildCaseScopeWhere(actor(RoleName.ACADEMIC_VICE_PRESIDENT))).toEqual({
      OR: [
        { currentLevel: { in: [CaseStage.ACADEMIC_VICE_PRESIDENT] } },
        { decisions: { some: { authorityLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT } } },
        { escalations: { some: { fromLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT } } },
        { escalations: { some: { toLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT } } },
      ],
    });
  });

  it('limits the President to President/Court or President-participated cases', () => {
    expect(buildCaseScopeWhere(actor(RoleName.PRESIDENT))).toEqual({
      OR: [
        { currentLevel: { in: [CaseStage.PRESIDENT, CaseStage.COURT] } },
        { decisions: { some: { authorityLevel: AuthorityLevel.PRESIDENT } } },
        { escalations: { some: { fromLevel: AuthorityLevel.PRESIDENT } } },
        { escalations: { some: { toLevel: AuthorityLevel.PRESIDENT } } },
      ],
    });
  });

  it('rejects system admins (no confidentiality access)', () => {
    expect(() => buildCaseScopeWhere(actor(RoleName.SYSTEM_ADMIN))).toThrowError(/permission/i);
  });
});

describe('listCases', () => {
  it('applies pagination and returns pagination meta', async () => {
    countMock.mockResolvedValue(23);
    findManyMock.mockResolvedValue([{ id: 'case-1' }]);

    const result = await listCases(actor(RoleName.INITIAL_APPEAL_COMMITTEE), {
      page: 3,
      limit: 10,
    });

    expect(countMock).toHaveBeenCalledWith({
      where: {
        OR: [
          { currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE },
          {
            currentStatus: {
              in: [CaseStatus.SUBMITTED, CaseStatus.UNDER_INVESTIGATION],
            },
          },
        ],
      },
    });
    expect(findManyMock).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 10 }));
    expect(result.meta).toEqual({
      page: 3,
      limit: 10,
      totalItems: 23,
      totalPages: 3,
    });
  });

  it('combines the role scope with the status filter', async () => {
    await listCases(actor(RoleName.STUDENT), {
      page: 1,
      limit: 10,
      status: CaseStatus.RESOLVED_CLOSED,
    });

    expect(countMock).toHaveBeenCalledWith({
      where: {
        AND: [{ studentId: 'user-STUDENT' }, { currentStatus: CaseStatus.RESOLVED_CLOSED }],
      },
    });
  });

  it('returns zero pages when there are no matching cases', async () => {
    const result = await listCases(actor(RoleName.STUDENT), {
      page: 1,
      limit: 10,
    });

    expect(result.meta.totalPages).toBe(0);
  });
});

describe('getCaseDetail', () => {
  it('throws 404 when the case does not exist', async () => {
    await expect(
      getCaseDetail(actor(RoleName.INITIAL_APPEAL_COMMITTEE), 'missing'),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CASE_NOT_FOUND' });
  });

  it('returns the full record for an authorized committee member', async () => {
    const record = detailRecord();
    findUniqueMock.mockResolvedValue(record);

    const result = await getCaseDetail(actor(RoleName.INITIAL_APPEAL_COMMITTEE), 'case-1');

    expect(findUniqueMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'case-1' },
        select: expect.objectContaining({
          decisions: expect.objectContaining({
            select: expect.objectContaining({ authorityId: true }),
          }),
          escalations: expect.objectContaining({
            select: expect.objectContaining({
              fromLevel: true,
              toLevel: true,
              reason: true,
              fromAuthority: { select: { id: true, fullName: true } },
            }),
          }),
        }),
      }),
    );
    expect(result).toEqual(record);
  });

  it('includes prior decisions and escalation records for reviewing authorities', async () => {
    findUniqueMock.mockResolvedValue(
      detailRecord({
        currentLevel: CaseStage.COLLEGE,
        currentStatus: CaseStatus.COLLEGE_REVIEW,
      }),
    );

    const result = await getCaseDetail(actor(RoleName.COLLEGE), 'case-1');

    expect(result.decisions).toHaveLength(1);
    expect(result.decisions[0].authorityId).toBe('department-user');
    expect(result.escalations).toHaveLength(1);
    expect(result.escalations[0]).toMatchObject({
      fromLevel: AuthorityLevel.DEPARTMENT,
      toLevel: AuthorityLevel.COLLEGE,
      reason: 'Unresolved at the Department level.',
      fromAuthority: { id: 'department-user', fullName: 'Department Head' },
    });
  });

  it('hides internal reports, report documents, and recommendations from the owner student', async () => {
    findUniqueMock.mockResolvedValue(detailRecord());

    const result = await getCaseDetail(actor(RoleName.STUDENT), 'case-1');

    expect(result.investigationReports).toEqual([]);
    expect(result.documents).toHaveLength(1);
    expect(result.documents[0].documentType).toBe(DocumentType.EVIDENCE);
    expect(result.decisions[0].recommendation).toBeNull();
    expect(result.decisions[0].description).toBe('The case was resolved.');
  });

  it('throws 403 when a student requests another student case', async () => {
    findUniqueMock.mockResolvedValue(detailRecord({ studentId: 'other-student' }));

    await expect(getCaseDetail(actor(RoleName.STUDENT), 'case-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });
});
