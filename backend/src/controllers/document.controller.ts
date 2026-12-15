import { NextFunction, Request, Response } from 'express';
import { documentService } from '../services/document.service';
import { ApiError } from '../utils/apiError';

function getSingleParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export const documentController = {
  async uploadEvidence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const caseId = getSingleParam(req.params.id);
      if (!caseId) {
        throw new ApiError(400, 'BAD_REQUEST', 'Case ID is required');
      }

      const requestedDocumentType =
        req.body && typeof req.body === 'object'
          ? (req.body as { documentType?: unknown }).documentType
          : undefined;

      const createdDocument = await documentService.uploadStudentEvidence({
        caseId,
        studentId: req.user.id,
        requestedDocumentType,
        file: req.file,
      });

      res.status(201).json({
        success: true,
        message: 'Evidence uploaded successfully',
        data: createdDocument,
      });
    } catch (error) {
      next(error);
    }
  },

  async downloadDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const docId = getSingleParam(req.params.docId);
      if (!docId) {
        throw new ApiError(400, 'BAD_REQUEST', 'Document ID is required');
      }

      const download = await documentService.getSignedDownloadUrl({
        docId,
        user: req.user,
      });

      res.status(200).json({
        success: true,
        data: download,
      });
    } catch (error) {
      next(error);
    }
  },
};
