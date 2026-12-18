import { createHash } from 'node:crypto';
import { AuthorityLevel, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { caseModel } from '../models/case.model';
import { ApiError } from '../utils/apiError';
import { generateNextCaseNumber, getCaseNumberPrefix } from '../utils/caseNumber';
import type { AuthenticatedUser } from '../types/express';
import type { CreateCaseInput, ListCasesQuery } from '../validators/case.validator';
import { canReadCase, isStudentAllowedDocumentType } from './authorization.service';
import { notificationService } from './notification.service';
import { referenceService } from './reference.service';

const MAX_TITLE_LENGTH = 80;
const MAX_CASE_NUMBER_RETRIES = 5;
const MAX_IDEMPOTENCY_RECOVERY_ATTEMPTS = 3;
const IDEMPOTENCY_RECOVERY_DELAY_MS = 15;

export interface SubmittedCase {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
  departmentId: string;
  categoryId: string;
  submissionDate: Date;
}

export interface SubmitCaseResult {
  case: SubmittedCase;
  replayed: boolean;
}

export function deriveCaseTitle(description: string): string {
  const normalized = description.trim().replace(/\s+/g, ' ');
  if (normalized.length <= MAX_TITLE_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_TITLE_LENGTH - 3).trimEnd()}...`;
}

export function computeCaseRequestHash(input: CreateCaseInput): string {
  const canonicalPayload = JSON.stringify({
    departmentId: input.departmentId.trim(),
    categoryId: input.categoryId.trim(),
    description: input.description.trim(),
  });

  return createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

function getPrismaUniqueTargets(error: unknown): string[] | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }

  const prismaError = error as { code?: unknown; meta?: { target?: unknown } };
  if (prismaError.code !== 'P2002') {
    return null;
  }

  const target = prismaError.meta?.target;
  if (Array.isArray(target)) {
    return target.filter((t): t is string => typeof t === 'string');
  }

  if (typeof target === 'string') {
    return [target];
  }

  return [];
}

function isCaseNumberUniqueConflict(error: unknown): boolean {
  const targets = getPrismaUniqueTargets(error);
  if (!targets) {
    return false;
  }

  return (
    targets.some((t) => t === 'caseNumber' || t.includes('Case_caseNumber_key')) &&
    !targets.some((t) => t === 'idempotencyKey' || t.includes('idempotencyKey'))
  );
}

function isIdempotencyUniqueConflict(error: unknown): boolean {
  const targets = getPrismaUniqueTargets(error);
  if (!targets) {
    return false;
  }

  return targets.some((t) => t === 'idempotencyKey' || t.includes('idempotencyKey'));
}

function toSubmittedCase(
  record: SubmittedCase & { idempotencyRequestHash?: unknown },
): SubmittedCase {
  return {
    id: record.id,
    caseNumber: record.caseNumber,
    title: record.title,
    description: record.description,
    currentStatus: record.currentStatus,
    currentLevel: record.currentLevel,
    departmentId: record.departmentId,
    categoryId: record.categoryId,
    submissionDate: record.submissionDate,
  };
}

async function resolveExistingIdempotentCase(
  studentId: string,
  idempotencyKey: string,
  requestHash: string,
): Promise<SubmitCaseResult | null> {
  const existing = await caseModel.findByStudentAndIdempotencyKey(studentId, idempotencyKey);
  if (!existing) {
    return null;
  }

  if (existing.idempotencyRequestHash !== requestHash) {
    throw new ApiError(
      409,
      'IDEMPOTENCY_KEY_REUSED',
      'Idempotency-Key has already been used with a different request payload',
    );
  }

  return {
    case: toSubmittedCase(existing),
    replayed: true,
  };
}

export const caseService = {
  async submitCase(
    studentId: string,
    input: CreateCaseInput,
    idempotencyKey: string,
  ): Promise<SubmitCaseResult> {
    const normalizedInput: CreateCaseInput = {
      departmentId: input.departmentId.trim(),
      categoryId: input.categoryId.trim(),
      description: input.description.trim(),
    };
    const requestHash = computeCaseRequestHash(normalizedInput);

    const existingReplay = await resolveExistingIdempotentCase(
      studentId,
      idempotencyKey,
      requestHash,
    );
    if (existingReplay) {
      return existingReplay;
    }

    await referenceService.assertActiveDepartment(normalizedInput.departmentId);
    await referenceService.assertActiveCategory(normalizedInput.categoryId);

    const derivedTitle = deriveCaseTitle(normalizedInput.description);
    let createdCase: SubmittedCase | undefined;

    for (let attempt = 1; attempt <= MAX_CASE_NUMBER_RETRIES; attempt += 1) {
      try {
        createdCase = await prisma.$transaction(async (tx) => {
          const year = new Date().getUTCFullYear();
          const prefix = getCaseNumberPrefix(year);
          const latest = await caseModel.findLatestCaseNumberByPrefix(tx, prefix);
          const caseNumber = generateNextCaseNumber(latest?.caseNumber, year);

          const submittedCase = await caseModel.createWithInitialHistory(tx, {
            caseNumber,
            title: derivedTitle,
            description: normalizedInput.description,
            studentId,
            departmentId: normalizedInput.departmentId,
            categoryId: normalizedInput.categoryId,
            idempotencyKey,
            idempotencyRequestHash: requestHash,
          });

          await notificationService.createCaseSubmittedNotification({
            studentId,
            caseId: submittedCase.id,
            caseNumber: submittedCase.caseNumber,
            tx,
          });

          return submittedCase;
        });
        break;
      } catch (error) {
        if (isIdempotencyUniqueConflict(error)) {
          for (
            let recoveryAttempt = 1;
            recoveryAttempt <= MAX_IDEMPOTENCY_RECOVERY_ATTEMPTS;
            recoveryAttempt += 1
          ) {
            const recovered = await resolveExistingIdempotentCase(
              studentId,
              idempotencyKey,
              requestHash,
            );
            if (recovered) {
              return recovered;
            }

            if (recoveryAttempt < MAX_IDEMPOTENCY_RECOVERY_ATTEMPTS) {
              await new Promise((resolve) => setTimeout(resolve, IDEMPOTENCY_RECOVERY_DELAY_MS));
            }
          }

          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'A concurrent submission with this Idempotency-Key could not be resolved. Please retry.',
          );
        }

        if (isCaseNumberUniqueConflict(error)) {
          if (attempt < MAX_CASE_NUMBER_RETRIES) {
            continue;
          }

          console.error(
            `Failed to allocate unique caseNumber after ${MAX_CASE_NUMBER_RETRIES} attempts`,
          );
          throw new ApiError(
            500,
            'CASE_NUMBER_CONFLICT',
            'Unable to allocate a unique case number. Please try again.',
          );
        }

        throw error;
      }
    }

    if (!createdCase) {
      throw new ApiError(500, 'INTERNAL_SERVER_ERROR', 'Unable to submit case');
    }

    return {
      case: createdCase,
      replayed: false,
    };
  },
};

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
      authorityId: true,
      authorityLevel: true,
      outcome: true,
      description: true,
      recommendation: true,
      decisionDate: true,
    },
  },
  escalations: {
    orderBy: { escalationDate: 'asc' },
    select: {
      id: true,
      caseId: true,
      fromAuthorityId: true,
      toAuthorityId: true,
      fromLevel: true,
      toLevel: true,
      reason: true,
      escalationDate: true,
      fromAuthority: { select: { id: true, fullName: true } },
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
  courtReferral: {
    select: {
      id: true,
      caseId: true,
      referredById: true,
      referralDate: true,
      referralDetails: true,
      courtOutcome: true,
      outcomeDate: true,
      referredBy: { select: { id: true, fullName: true } },
    },
  },
};

const PRE_DEPARTMENT_STATUSES: readonly CaseStatus[] = [
  CaseStatus.SUBMITTED,
  CaseStatus.UNDER_INVESTIGATION,
];

function buildAuthorityParticipationWhere(
  authorityLevel: AuthorityLevel,
  currentStages: CaseStage[],
): Prisma.CaseWhereInput {
  return {
    OR: [
      { currentLevel: { in: currentStages } },
      { decisions: { some: { authorityLevel } } },
      { escalations: { some: { fromLevel: authorityLevel } } },
      { escalations: { some: { toLevel: authorityLevel } } },
    ],
  };
}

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
        AND: [
          { departmentId: user.departmentId },
          { NOT: { currentStatus: { in: [...PRE_DEPARTMENT_STATUSES] } } },
          buildAuthorityParticipationWhere(AuthorityLevel.DEPARTMENT, [CaseStage.DEPARTMENT]),
        ],
      };

    case RoleName.COLLEGE:
      return buildAuthorityParticipationWhere(AuthorityLevel.COLLEGE, [CaseStage.COLLEGE]);

    case RoleName.ACADEMIC_VICE_PRESIDENT:
      return buildAuthorityParticipationWhere(AuthorityLevel.ACADEMIC_VICE_PRESIDENT, [
        CaseStage.ACADEMIC_VICE_PRESIDENT,
      ]);

    case RoleName.PRESIDENT:
      return buildAuthorityParticipationWhere(AuthorityLevel.PRESIDENT, [
        CaseStage.PRESIDENT,
        CaseStage.COURT,
      ]);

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
        updatedAt: true,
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

  if (!(await canReadCase(user, caseRecord))) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this case.');
  }

  if (user.role !== RoleName.STUDENT) {
    return caseRecord;
  }

  return {
    ...caseRecord,
    documents: caseRecord.documents.filter((document) =>
      isStudentAllowedDocumentType(document.documentType),
    ),
    investigationReports: [],
    decisions: caseRecord.decisions.map((decision) => ({
      ...decision,
      recommendation: null,
    })),
  };
}
