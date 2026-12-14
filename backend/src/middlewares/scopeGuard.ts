import { NextFunction, Request, RequestHandler, Response } from 'express';
import { prisma } from '../config/prisma';
import {
  canAccessCase,
  canDownloadDocument,
} from '../services/authorization.service';
import { ApiError } from '../utils/apiError';

function getParam(req: Request, paramKey: string): string | undefined {
  const value = req.params[paramKey];
  return Array.isArray(value) ? value[0] : value;
}

export function authorizeCaseAccess(paramKey = 'id'): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const caseId = getParam(req, paramKey);
      if (!caseId) {
        throw new ApiError(400, 'BAD_REQUEST', 'Case ID is required');
      }

      const caseRecord = await prisma.case.findUnique({
        where: { id: caseId },
        select: {
          id: true,
          studentId: true,
          departmentId: true,
          currentStatus: true,
          currentLevel: true,
        },
      });

      if (!caseRecord) {
        throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found');
      }

      if (!canAccessCase(req.user, caseRecord)) {
        throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to access this case');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function authorizeDocumentAccess(paramKey = 'docId'): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const docId = getParam(req, paramKey);
      if (!docId) {
        throw new ApiError(400, 'BAD_REQUEST', 'Document ID is required');
      }

      const document = await prisma.document.findUnique({
        where: { id: docId },
        select: {
          id: true,
          documentType: true,
          uploadedById: true,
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

      if (!document) {
        throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }

      if (!canDownloadDocument(req.user, document)) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to access this document',
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
