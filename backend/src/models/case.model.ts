import { CaseStage, CaseStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { CaseHistoryEventType, recordCaseHistory } from '../services/case-history.service';

const caseSubmissionSelect = {
  id: true,
  caseNumber: true,
  title: true,
  description: true,
  currentStatus: true,
  currentLevel: true,
  departmentId: true,
  categoryId: true,
  submissionDate: true,
} as const;

const caseIdempotencyLookupSelect = {
  ...caseSubmissionSelect,
  idempotencyRequestHash: true,
} as const;

export interface CreateCaseWithHistoryData {
  caseNumber: string;
  title: string;
  description: string;
  studentId: string;
  departmentId: string;
  categoryId: string;
  idempotencyKey: string;
  idempotencyRequestHash: string;
}

export const caseModel = {
  findByStudentAndIdempotencyKey(studentId: string, idempotencyKey: string) {
    return prisma.case.findUnique({
      where: {
        studentId_idempotencyKey: {
          studentId,
          idempotencyKey,
        },
      },
      select: caseIdempotencyLookupSelect,
    });
  },

  findLatestCaseNumberByPrefix(tx: Prisma.TransactionClient, prefix: string) {
    return tx.case.findFirst({
      where: {
        caseNumber: {
          startsWith: prefix,
        },
      },
      orderBy: {
        caseNumber: 'desc',
      },
      select: {
        caseNumber: true,
      },
    });
  },

  async createWithInitialHistory(tx: Prisma.TransactionClient, data: CreateCaseWithHistoryData) {
    const createdCase = await tx.case.create({
      data: {
        caseNumber: data.caseNumber,
        title: data.title,
        description: data.description,
        currentStatus: CaseStatus.SUBMITTED,
        currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
        studentId: data.studentId,
        departmentId: data.departmentId,
        categoryId: data.categoryId,
        idempotencyKey: data.idempotencyKey,
        idempotencyRequestHash: data.idempotencyRequestHash,
      },
      select: caseSubmissionSelect,
    });

    await recordCaseHistory({
      tx,
      caseId: createdCase.id,
      actorId: data.studentId,
      eventType: CaseHistoryEventType.CASE_SUBMITTED,
      description: `Case ${createdCase.caseNumber} submitted by student.`,
      previousStatus: null,
      newStatus: CaseStatus.SUBMITTED,
    });

    return createdCase;
  },
};
