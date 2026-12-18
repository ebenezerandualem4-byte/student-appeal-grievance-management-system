import { CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';
import { documentModel } from '../models/document.model';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import { MAX_CASE_ATTACHMENTS, validateUploadedFile } from '../utils/fileValidation';
import { findAuthorityConfig } from './decisions/authority-hierarchy';
import { storageService } from './storage.service';
import { CaseHistoryEventType, recordCaseHistory } from './case-history.service';

const CLOSED_CASE_STATUSES = new Set<CaseStatus>([
  CaseStatus.RESOLVED_CLOSED,
  CaseStatus.COURT_OUTCOME_RECORDED,
]);

/**
 * Handles private authority report/finding uploads for Department, College,
 * Academic VP, and President stages with CaseHistory audit logging.
 */
export const authorityReportService = {
  async uploadAuthorityReport(params: {
    caseId: string;
    actor: AuthenticatedUser;
    file:
      | {
          originalname: string;
          mimetype: string;
          size: number;
          buffer: Buffer;
        }
      | undefined;
  }) {
    const config = findAuthorityConfig(params.actor.role);
    if (!config) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'You do not have permission to upload a report for this case.',
      );
    }

    const caseRecord = await prisma.case.findUnique({
      where: { id: params.caseId },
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

    if (params.actor.role === RoleName.DEPARTMENT) {
      if (!params.actor.departmentId || params.actor.departmentId !== caseRecord.departmentId) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to upload a report for this case.',
        );
      }
    }

    if (caseRecord.currentLevel !== config.stage) {
      throw new ApiError(
        409,
        'INVALID_STATE_TRANSITION',
        `Reports can only be uploaded while the case is at the ${config.label} stage.`,
      );
    }

    if (CLOSED_CASE_STATUSES.has(caseRecord.currentStatus)) {
      throw new ApiError(400, 'CASE_CLOSED', 'Cannot upload a report to a closed case.');
    }

    const validatedFile = validateUploadedFile(params.file);

    const existingCount = await documentModel.countByCaseId(
      params.caseId,
      DocumentType.AUTHORITY_REPORT,
    );
    if (existingCount >= MAX_CASE_ATTACHMENTS) {
      throw new ApiError(
        400,
        'ATTACHMENT_LIMIT_EXCEEDED',
        `Maximum of ${MAX_CASE_ATTACHMENTS} authority reports per case reached`,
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
          DocumentType.AUTHORITY_REPORT,
        );
        if (!locked) {
          throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
        }

        if (locked.currentLevel !== config.stage) {
          throw new ApiError(
            409,
            'INVALID_STATE_TRANSITION',
            `Reports can only be uploaded while the case is at the ${config.label} stage.`,
          );
        }

        if (CLOSED_CASE_STATUSES.has(locked.currentStatus)) {
          throw new ApiError(400, 'CASE_CLOSED', 'Cannot upload a report to a closed case.');
        }

        if (locked.documentCount >= MAX_CASE_ATTACHMENTS) {
          throw new ApiError(
            400,
            'ATTACHMENT_LIMIT_EXCEEDED',
            `Maximum of ${MAX_CASE_ATTACHMENTS} authority reports per case reached`,
          );
        }

        const document = await documentModel.create(tx, {
          caseId: params.caseId,
          uploadedById: params.actor.id,
          documentType: DocumentType.AUTHORITY_REPORT,
          fileName: validatedFile.sanitizedFileName,
          mimeType: validatedFile.mimeType,
          fileSizeBytes: validatedFile.fileSizeBytes,
          storagePath,
        });

        await recordCaseHistory({
          tx,
          caseId: params.caseId,
          actorId: params.actor.id,
          eventType: CaseHistoryEventType.DOCUMENT_UPLOADED,
          description: `${config.label} uploaded an authority report.`,
          previousStatus: locked.currentStatus,
          newStatus: locked.currentStatus,
        });

        return document;
      });
    } catch (error) {
      try {
        await storageService.removeFile(storagePath);
      } catch (cleanupError) {
        console.error(
          'Failed to clean up orphaned storage object:',
          cleanupError instanceof Error ? cleanupError.message : 'Unknown error',
        );
      }
      throw error;
    }
  },
};
