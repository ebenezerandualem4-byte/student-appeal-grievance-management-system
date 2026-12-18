import { CaseStatus, DocumentType } from '@prisma/client';
import { prisma } from '../config/prisma';
import { documentModel } from '../models/document.model';
import { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import {
  MAX_CASE_ATTACHMENTS,
  validateUploadedFile,
} from '../utils/fileValidation';
import { canDownloadDocumentWithHistory } from './authorization.service';
import { storageService } from './storage.service';
import { CaseHistoryEventType, recordCaseHistory } from './case-history.service';

const CLOSED_CASE_STATUSES = new Set<CaseStatus>([
  CaseStatus.RESOLVED_CLOSED,
  CaseStatus.COURT_OUTCOME_RECORDED,
]);

export interface UploadedDocumentMetadata {
  id: string;
  caseId: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: Date;
}

export const documentService = {
  async uploadStudentEvidence(params: {
    caseId: string;
    studentId: string;
    requestedDocumentType?: unknown;
    file:
      | {
          originalname: string;
          mimetype: string;
          size: number;
          buffer: Buffer;
        }
      | undefined;
  }): Promise<UploadedDocumentMetadata> {
    if (
      params.requestedDocumentType !== undefined &&
      params.requestedDocumentType !== '' &&
      params.requestedDocumentType !== DocumentType.EVIDENCE
    ) {
      throw new ApiError(
        400,
        'INVALID_DOCUMENT_TYPE',
        'Students may only upload EVIDENCE documents',
      );
    }

    const caseRecord = await documentModel.findCaseForUpload(params.caseId);

    if (!caseRecord) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found');
    }

    if (caseRecord.studentId !== params.studentId) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to access this case');
    }

    if (CLOSED_CASE_STATUSES.has(caseRecord.currentStatus)) {
      throw new ApiError(400, 'CASE_CLOSED', 'Cannot upload evidence to a closed case');
    }

    const validatedFile = await validateUploadedFile(params.file);
    const sanitizedFileName = validatedFile.sanitizedFileName;

    const existingCount = await documentModel.countByCaseId(params.caseId, DocumentType.EVIDENCE);

    if (existingCount >= MAX_CASE_ATTACHMENTS) {
      throw new ApiError(
        400,
        'ATTACHMENT_LIMIT_EXCEEDED',
        `Maximum of ${MAX_CASE_ATTACHMENTS} documents per case reached`,
      );
    }

    const storagePath = storageService.buildStoragePath(params.caseId, sanitizedFileName);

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
          DocumentType.EVIDENCE,
        );

        if (!locked) {
          throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found');
        }

        if (CLOSED_CASE_STATUSES.has(locked.currentStatus)) {
          throw new ApiError(400, 'CASE_CLOSED', 'Cannot upload evidence to a closed case');
        }

        if (locked.documentCount >= MAX_CASE_ATTACHMENTS) {
          throw new ApiError(
            400,
            'ATTACHMENT_LIMIT_EXCEEDED',
            `Maximum of ${MAX_CASE_ATTACHMENTS} documents per case reached`,
          );
        }

        const document = await documentModel.create(tx, {
          caseId: params.caseId,
          uploadedById: params.studentId,
          documentType: DocumentType.EVIDENCE,
          fileName: sanitizedFileName,
          mimeType: validatedFile.mimeType,
          fileSizeBytes: validatedFile.fileSizeBytes,
          storagePath,
        });

        await recordCaseHistory({
          tx,
          caseId: params.caseId,
          actorId: params.studentId,
          eventType: CaseHistoryEventType.DOCUMENT_UPLOADED,
          description: 'Student uploaded an EVIDENCE document.',
          previousStatus: locked.currentStatus,
          newStatus: locked.currentStatus,
        });

        return document;
      });
    } catch (dbError) {
      try {
        await storageService.removeFile(storagePath);
      } catch {
        console.error('Failed to clean up orphaned storage object');
      }

      throw dbError;
    }
  },

  async getSignedDownloadUrl(params: {
    docId: string;
    user: AuthenticatedUser;
  }): Promise<{ signedUrl: string; expiresInSeconds: number }> {
    const doc = await documentModel.findByIdWithCase(params.docId);

    if (!doc) {
      throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    if (!(await canDownloadDocumentWithHistory(params.user, doc))) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to access this document');
    }

    return storageService.createSignedDownloadUrl(doc.storagePath);
  },
};
