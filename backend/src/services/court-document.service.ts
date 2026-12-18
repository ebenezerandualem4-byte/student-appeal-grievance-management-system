import { CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';
import { documentModel } from '../models/document.model';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import { MAX_CASE_ATTACHMENTS, validateUploadedFile } from '../utils/fileValidation';
import { storageService } from './storage.service';

export interface UploadedCourtFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

function assertCourtDocumentUploadAllowed(params: {
  actor: AuthenticatedUser;
  currentLevel: CaseStage;
  currentStatus: CaseStatus;
}): void {
  if (params.currentStatus === CaseStatus.RESOLVED_CLOSED) {
    throw new ApiError(400, 'CASE_CLOSED', 'Cannot upload a Court document to a closed case.');
  }

  if (params.currentLevel !== CaseStage.COURT) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      'Court documents can only be uploaded for cases referred to the Court.',
    );
  }

  if (
    params.actor.role === RoleName.SYSTEM_ADMIN &&
    params.currentStatus !== CaseStatus.REFERRED_TO_COURT
  ) {
    throw new ApiError(
      409,
      'INVALID_STATE_TRANSITION',
      'System Administrators can only upload Court documents while awaiting a Court outcome.',
    );
  }
}

/**
 * Handles optional Court referral/outcome PDF and image uploads (PDF, JPEG, PNG)
 * stored as DocumentType.COURT_DOCUMENT so the case-owning student and authorized
 * staff can download them while other students remain blocked.
 */
export const courtDocumentService = {
  async uploadCourtDocument(params: {
    caseId: string;
    actor: AuthenticatedUser;
    file: UploadedCourtFile | undefined;
  }) {
    if (params.actor.role !== RoleName.PRESIDENT && params.actor.role !== RoleName.SYSTEM_ADMIN) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Only the President or System Administrator can upload Court documents.',
      );
    }

    const caseRecord = await prisma.case.findUnique({
      where: { id: params.caseId },
      select: {
        id: true,
        currentStatus: true,
        currentLevel: true,
      },
    });

    if (!caseRecord) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
    }

    assertCourtDocumentUploadAllowed({
      actor: params.actor,
      currentLevel: caseRecord.currentLevel,
      currentStatus: caseRecord.currentStatus,
    });

    const validatedFile = validateUploadedFile(params.file);

    const existingCount = await documentModel.countByCaseId(
      params.caseId,
      DocumentType.COURT_DOCUMENT,
    );
    if (existingCount >= MAX_CASE_ATTACHMENTS) {
      throw new ApiError(
        400,
        'ATTACHMENT_LIMIT_EXCEEDED',
        `Maximum of ${MAX_CASE_ATTACHMENTS} Court documents per case reached.`,
      );
    }

    const storagePath = storageService.buildStoragePath(
      params.caseId,
      validatedFile.sanitizedFileName,
    );
    await storageService.uploadFile({
      storagePath,
      buffer: validatedFile.buffer,
      mimeType: validatedFile.mimeType,
    });

    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await documentModel.lockCaseAndCountDocuments(
          tx,
          params.caseId,
          DocumentType.COURT_DOCUMENT,
        );
        if (!locked) {
          throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
        }

        assertCourtDocumentUploadAllowed({
          actor: params.actor,
          currentLevel: locked.currentLevel,
          currentStatus: locked.currentStatus,
        });

        if (locked.documentCount >= MAX_CASE_ATTACHMENTS) {
          throw new ApiError(
            400,
            'ATTACHMENT_LIMIT_EXCEEDED',
            `Maximum of ${MAX_CASE_ATTACHMENTS} Court documents per case reached.`,
          );
        }

        const created = await documentModel.create(tx, {
          caseId: params.caseId,
          uploadedById: params.actor.id,
          documentType: DocumentType.COURT_DOCUMENT,
          fileName: validatedFile.sanitizedFileName,
          mimeType: validatedFile.mimeType,
          fileSizeBytes: validatedFile.fileSizeBytes,
          storagePath,
        });

        await tx.caseHistory.create({
          data: {
            caseId: params.caseId,
            userId: params.actor.id,
            activityDescription: `External Court document attached (${validatedFile.sanitizedFileName}).`,
            previousStatus: locked.currentStatus,
            newStatus: locked.currentStatus,
          },
        });

        return created;
      });
    } catch (dbError) {
      try {
        await storageService.removeFile(storagePath);
      } catch (cleanupError) {
        console.error(
          'Failed to clean up orphaned Court document storage object:',
          cleanupError instanceof Error ? cleanupError.message : 'Unknown error',
        );
      }
      throw dbError;
    }
  },
};
