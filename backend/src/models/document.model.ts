import { CaseStage, CaseStatus, DocumentType, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

const documentPublicSelect = {
  id: true,
  caseId: true,
  documentType: true,
  fileName: true,
  mimeType: true,
  fileSizeBytes: true,
  uploadDate: true,
} as const;

export interface CreateDocumentData {
  caseId: string;
  uploadedById: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
}

export const documentModel = {
  findCaseForUpload(caseId: string) {
    return prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        studentId: true,
        currentStatus: true,
      },
    });
  },

  countByCaseId(caseId: string, documentType?: DocumentType) {
    return prisma.document.count({
      where: documentType ? { caseId, documentType } : { caseId },
    });
  },

  async lockCaseAndCountDocuments(
    tx: Prisma.TransactionClient,
    caseId: string,
    documentType?: DocumentType,
  ): Promise<{ currentStatus: CaseStatus; currentLevel: CaseStage; documentCount: number } | null> {
    const lockedCases = await tx.$queryRaw<
      Array<{ id: string; currentStatus: CaseStatus; currentLevel: CaseStage }>
    >`
      SELECT "id", "currentStatus", "currentLevel"
      FROM "Case"
      WHERE "id" = ${caseId}
      FOR UPDATE
    `;

    const lockedCase = lockedCases[0];
    if (!lockedCase) {
      return null;
    }

    const documentCount = await tx.document.count({
      where: documentType ? { caseId, documentType } : { caseId },
    });

    return {
      currentStatus: lockedCase.currentStatus,
      currentLevel: lockedCase.currentLevel,
      documentCount,
    };
  },

  create(tx: Prisma.TransactionClient, data: CreateDocumentData) {
    return tx.document.create({
      data,
      select: documentPublicSelect,
    });
  },

  findByIdWithCase(docId: string) {
    return prisma.document.findUnique({
      where: { id: docId },
      select: {
        id: true,
        caseId: true,
        documentType: true,
        uploadedById: true,
        fileName: true,
        mimeType: true,
        fileSizeBytes: true,
        storagePath: true,
        uploadDate: true,
        case: {
          select: {
            id: true,
            studentId: true,
            departmentId: true,
            currentStatus: true,
            currentLevel: true,
          },
        },
      },
    });
  },
};
